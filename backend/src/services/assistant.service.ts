import { env } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";
import {
  Product,
  PRODUCT_CATEGORIES,
  type ProductCategory,
  type ProductDocument,
} from "../models/product.model.js";
import type { AssistantChatInput, AssistantHistoryItem } from "../validators/assistant.validator.js";

const MAX_RETRIEVED_PRODUCTS = 6;
const MAX_RECOMMENDATIONS = 4;
const GEMINI_ATTEMPT_TIMEOUT_MS = 7_000;
const GEMINI_TOTAL_BUDGET_MS = 20_000;
const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3-flash-preview",
] as const;
const RETRYABLE_UPSTREAM_STATUSES = new Set([429, 502, 503, 504]);

const STOP_WORDS = new Set([
  "a", "an", "and", "any", "are", "as", "at", "available", "be", "between",
  "buy", "can", "cheap", "cheaper", "cheapest", "color", "colors", "colour",
  "colours", "compare", "cost", "do", "does", "for", "from", "get", "good",
  "have", "hello", "help", "hi", "how", "i", "in", "info", "information",
  "is", "it", "looking", "me", "more", "much", "need", "of", "on", "one",
  "or", "please", "price", "prices", "product", "products", "recommend",
  "recommendation", "recommendations", "show", "size", "sizes", "some",
  "stock", "suggest", "tell", "than", "that", "the", "their", "them",
  "there", "these", "this", "those", "to", "under", "below", "above",
  "over", "want", "what", "which", "with", "would", "you", "your", "atelier",
]);

const CATEGORY_SYNONYMS: Array<{ category: ProductCategory; terms: string[] }> = [
  {
    category: "Clothing",
    terms: ["clothing", "clothes", "apparel", "shirt", "shirts", "linen", "cotton", "top", "tops", "wear", "dress"],
  },
  {
    category: "Watches",
    terms: ["watch", "watches", "timepiece", "timepieces", "chronograph", "horology", "dial"],
  },
  {
    category: "Footwear",
    terms: ["footwear", "shoe", "shoes", "sandal", "sandals", "slide", "slides", "loafer", "loafers", "suede", "cork"],
  },
  {
    category: "Home & Living",
    terms: ["home", "living", "sofa", "sofas", "couch", "furniture", "seater", "decor", "ceramic", "interior"],
  },
  {
    category: "Beauty Products",
    terms: ["beauty", "skincare", "skin", "acne", "serum", "kit", "set", "cosmetic", "botanical", "cleanser"],
  },
  {
    category: "Bags",
    terms: ["bag", "bags", "handbag", "handbags", "purse", "purses", "tote", "shoulder", "laptop", "messenger", "carryall"],
  },
];

const GENERAL_DISCOVERY_PATTERN =
  /\b(categories|category|departments|collection|collections|catalogue|catalog|sell|offer|featured|popular|everything|all products|what do you have)\b/i;

export interface RecommendedProductSummary {
  _id: string;
  name: string;
  slug: string;
  category: ProductCategory;
  brand?: string;
  price: number;
  discountPrice?: number;
  stock: number;
  image?: {
    secure_url: string;
    alt: string;
  };
  colors: Array<{ name: string; hex: string }>;
  sizes: string[];
}

export interface AssistantChatResult {
  reply: string;
  recommendations: RecommendedProductSummary[];
  retrievedCount: number;
}

interface ParsedQuery {
  tokens: string[];
  categories: ProductCategory[];
  minPrice?: number;
  maxPrice?: number;
  isGeneralDiscovery: boolean;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9&\s"-]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token) && !/^\d+$/.test(token));
}

function extractPriceBounds(text: string): { minPrice?: number; maxPrice?: number } {
  const normalized = text.replace(/,/g, "");
  let minPrice: number | undefined;
  let maxPrice: number | undefined;

  const betweenMatch = normalized.match(
    /\b(?:between|from)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(?:and|to|-)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)/i,
  );
  if (betweenMatch) {
    const first = Number(betweenMatch[1]);
    const second = Number(betweenMatch[2]);
    if (Number.isFinite(first) && Number.isFinite(second)) {
      minPrice = Math.min(first, second);
      maxPrice = Math.max(first, second);
      return { minPrice, maxPrice };
    }
  }

  const maxMatch = normalized.match(
    /\b(?:under|below|less than|max|maximum|within|budget(?: of)?|upto|up to)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)/i,
  );
  if (maxMatch) {
    const val = Number(maxMatch[1]);
    if (Number.isFinite(val)) maxPrice = val;
  }

  const minMatch = normalized.match(
    /\b(?:above|over|more than|min|minimum|at least|starting)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)/i,
  );
  if (minMatch) {
    const val = Number(minMatch[1]);
    if (Number.isFinite(val)) minPrice = val;
  }

  return { minPrice, maxPrice };
}

function detectCategories(text: string): ProductCategory[] {
  const lower = text.toLowerCase();
  const matched = new Set<ProductCategory>();

  for (const cat of PRODUCT_CATEGORIES) {
    if (lower.includes(cat.toLowerCase())) {
      matched.add(cat);
    }
  }

  for (const entry of CATEGORY_SYNONYMS) {
    if (entry.terms.some((term) => new RegExp(`\\b${escapeRegex(term)}\\b`, "i").test(lower))) {
      matched.add(entry.category);
    }
  }

  return Array.from(matched);
}

function parseUserQuery(message: string, history: AssistantHistoryItem[]): ParsedQuery {
  const currentTokens = tokenize(message);
  const currentCategories = detectCategories(message);
  const priceBounds = extractPriceBounds(message);
  const isGeneralDiscovery = GENERAL_DISCOVERY_PATTERN.test(message);

  // Use recent history for follow-up queries (e.g. "compare them", "what colors?")
  let tokens = currentTokens;
  let categories = currentCategories;

  if ((tokens.length <= 2 || categories.length === 0) && history.length > 0) {
    const recentText = history
      .slice(-4)
      .map((item) => item.content)
      .join(" ");
    const historyTokens = tokenize(recentText);
    const historyCategories = detectCategories(recentText);

    if (tokens.length === 0) {
      tokens = historyTokens.slice(-8);
    } else if (tokens.length <= 2) {
      tokens = Array.from(new Set([...tokens, ...historyTokens.slice(-6)]));
    }

    if (categories.length === 0 && historyCategories.length > 0 && currentTokens.length <= 3) {
      categories = historyCategories;
    }
  }

  return {
    tokens: Array.from(new Set(tokens)).slice(0, 10),
    categories,
    minPrice: priceBounds.minPrice,
    maxPrice: priceBounds.maxPrice,
    isGeneralDiscovery,
  };
}

function effectivePrice(product: Pick<ProductDocument, "price" | "discountPrice">): number {
  return product.discountPrice !== undefined && product.discountPrice < product.price
    ? product.discountPrice
    : product.price;
}

function scoreProduct(product: ProductDocument, parsed: ParsedQuery): number {
  let score = 0;
  const nameLower = product.name.toLowerCase();
  const categoryLower = product.category.toLowerCase();
  const brandLower = (product.brand ?? "").toLowerCase();
  const descLower = product.description.toLowerCase();
  const colorsLower = product.colors.map((c) => c.name.toLowerCase()).join(" ");
  const sizesLower = product.sizes.map((s) => s.toLowerCase()).join(" ");
  const specsLower = Object.entries(product.specifications ?? {})
    .map(([k, v]) => `${k} ${String(v)}`.toLowerCase())
    .join(" ");

  if (parsed.categories.includes(product.category)) {
    score += 12;
  }

  for (const token of parsed.tokens) {
    if (nameLower.includes(token)) score += 10;
    if (brandLower.includes(token)) score += 8;
    if (categoryLower.includes(token)) score += 6;
    if (colorsLower.includes(token)) score += 6;
    if (sizesLower.split(/\s+/).includes(token)) score += 5;
    if (specsLower.includes(token)) score += 4;
    if (descLower.includes(token)) score += 3;
  }

  const price = effectivePrice(product);
  if (parsed.maxPrice !== undefined && price <= parsed.maxPrice) {
    score += 4;
  }
  if (parsed.minPrice !== undefined && price >= parsed.minPrice) {
    score += 4;
  }

  if (product.stock > 0) {
    score += 1;
  }

  return score;
}

/**
 * Dynamically retrieves up to MAX_RETRIEVED_PRODUCTS active products from MongoDB
 * relevant to the customer's natural-language query.
 */
export async function retrieveRelevantProducts(
  message: string,
  history: AssistantHistoryItem[],
): Promise<ProductDocument[]> {
  const parsed = parseUserQuery(message, history);

  const filter: Record<string, unknown> = { isActive: true };
  const andConditions: Record<string, unknown>[] = [];

  if (parsed.minPrice !== undefined || parsed.maxPrice !== undefined) {
    const priceCond: Record<string, number> = {};
    if (parsed.minPrice !== undefined) priceCond.$gte = parsed.minPrice;
    if (parsed.maxPrice !== undefined) priceCond.$lte = parsed.maxPrice;

    andConditions.push({
      $or: [
        { discountPrice: priceCond },
        { discountPrice: { $exists: false }, price: priceCond },
        { price: priceCond },
      ],
    });
  }

  if (parsed.categories.length > 0 && parsed.tokens.length === 0) {
    andConditions.push({ category: { $in: parsed.categories } });
  } else if (parsed.tokens.length > 0 || parsed.categories.length > 0) {
    const orClauses: Record<string, unknown>[] = [];

    if (parsed.categories.length > 0) {
      orClauses.push({ category: { $in: parsed.categories } });
    }

    for (const token of parsed.tokens) {
      const regex = new RegExp(escapeRegex(token), "i");
      orClauses.push(
        { name: regex },
        { brand: regex },
        { description: regex },
        { "colors.name": regex },
        { sizes: regex },
      );
    }

    if (orClauses.length > 0) {
      andConditions.push({ $or: orClauses });
    }
  }

  if (andConditions.length > 0) {
    filter.$and = andConditions;
  }

  // General discovery fallback when user asks what ATELIER carries without specific product terms
  if (
    parsed.isGeneralDiscovery &&
    parsed.tokens.length === 0 &&
    parsed.categories.length === 0 &&
    parsed.minPrice === undefined &&
    parsed.maxPrice === undefined
  ) {
    const allActive = await Product.find({ isActive: true })
      .sort({ createdAt: -1 })
      .limit(24)
      .exec();

    const perCategory = new Map<ProductCategory, ProductDocument>();
    for (const item of allActive) {
      if (!perCategory.has(item.category)) {
        perCategory.set(item.category, item);
      }
      if (perCategory.size >= MAX_RETRIEVED_PRODUCTS) break;
    }
    return Array.from(perCategory.values());
  }

  // If user neither mentioned a category, price range, nor product keyword, return empty
  if (
    parsed.tokens.length === 0 &&
    parsed.categories.length === 0 &&
    parsed.minPrice === undefined &&
    parsed.maxPrice === undefined
  ) {
    return [];
  }

  const candidates = await Product.find(filter)
    .sort({ createdAt: -1 })
    .limit(24)
    .exec();

  if (candidates.length === 0) {
    return [];
  }

  const scored = candidates
    .map((product) => ({ product, score: scoreProduct(product, parsed) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, MAX_RETRIEVED_PRODUCTS).map((entry) => entry.product);
}

function buildProductContext(products: ProductDocument[]): string {
  if (products.length === 0) {
    return "NO_MATCHING_PRODUCTS_FOUND";
  }

  const serialized = products.map((product) => ({
    id: String(product._id),
    name: product.name,
    slug: product.slug,
    category: product.category,
    brand: product.brand ?? null,
    priceINR: product.price,
    discountPriceINR: product.discountPrice ?? null,
    effectivePriceINR: effectivePrice(product),
    stock: product.stock,
    inStock: product.stock > 0,
    colors: product.colors.map((c) => c.name),
    sizes: product.sizes,
    specifications: product.specifications ?? {},
    description: product.description.slice(0, 400),
  }));

  return JSON.stringify(serialized, null, 2);
}

function toRecommendationSummary(product: ProductDocument): RecommendedProductSummary {
  const firstImage = product.images[0];
  return {
    _id: String(product._id),
    name: product.name,
    slug: product.slug,
    category: product.category,
    brand: product.brand || undefined,
    price: product.price,
    discountPrice: product.discountPrice,
    stock: product.stock,
    image: firstImage
      ? {
          secure_url: firstImage.secure_url,
          alt: firstImage.alt || product.name,
        }
      : undefined,
    colors: product.colors.map((c) => ({ name: c.name, hex: c.hex })),
    sizes: product.sizes,
  };
}

interface GeminiJsonOutput {
  reply: string;
  recommendedProductIds: string[];
}

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

const SYSTEM_INSTRUCTION = `You are the ATELIER Personal Shopping Concierge for a luxury fashion and home-living e-commerce house.
Your tone is refined, concise, warm, and helpful. Currency is Indian Rupees (₹ / INR).

STRICT GROUNDING RULES:
1. You MUST answer ONLY using the RETRIEVED_CATALOGUE_CONTEXT provided in the prompt.
2. NEVER invent, guess, or extrapolate products, prices, discounts, stock counts, sizes, colours, brands, materials, or specifications that are not explicitly present in RETRIEVED_CATALOGUE_CONTEXT.
3. If RETRIEVED_CATALOGUE_CONTEXT is "NO_MATCHING_PRODUCTS_FOUND", clearly state that no matching active products were found in the current ATELIER catalogue, and suggest the customer browse our six departments: Clothing, Watches, Footwear, Home & Living, Beauty Products, and Bags. Return an empty recommendedProductIds array.
4. If the customer asks about an attribute (for example size, brand, material, or warranty) that is empty or missing for a retrieved product, explicitly state that this detail is not listed for that item.
5. When comparing products, compare only the retrieved fields (price, discount price, stock, colours, sizes, specifications, description).
6. In "recommendedProductIds", include ONLY exact "id" strings from RETRIEVED_CATALOGUE_CONTEXT for products you directly recommend or discuss (up to 4 IDs).`;

interface GeminiGenerationResult {
  output: GeminiJsonOutput;
  modelUsed: string;
  attempts: number;
}

class RetryableModelError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "RetryableModelError";
    this.statusCode = statusCode;
  }
}

async function callGeminiModel(
  model: string,
  apiKey: string,
  requestBody: string,
  timeoutMs: number,
): Promise<GeminiJsonOutput> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: requestBody,
      signal: controller.signal,
    });
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new RetryableModelError(
        "The ATELIER concierge took too long to respond. Please try again.",
        504,
      );
    }
    throw new RetryableModelError(
      "Unable to reach the AI service right now. Please try again.",
      502,
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let providerMessage = "";
    try {
      const errBody = (await response.json()) as GeminiApiResponse;
      if (errBody.error?.message) {
        providerMessage = errBody.error.message;
      }
    } catch {
      // Ignore non-JSON error
    }

    if (RETRYABLE_UPSTREAM_STATUSES.has(response.status)) {
      const friendlyMessage =
        response.status === 429
          ? "ATELIER Concierge is receiving too many requests right now. Please try again in a moment."
          : response.status === 504
            ? "The ATELIER concierge took too long to respond. Please try again."
            : "ATELIER Concierge is temporarily busy due to high demand. Please try again shortly.";
      throw new RetryableModelError(friendlyMessage, response.status);
    }

    // Non-retryable client/auth/model errors (400, 401, 403, 404, etc.): do not fallback
    throw new AppError(
      providerMessage || `AI provider error (${response.status})`,
      response.status >= 400 && response.status < 500 ? 502 : response.status,
    );
  }

  let data: GeminiApiResponse;
  try {
    data = (await response.json()) as GeminiApiResponse;
  } catch {
    throw new RetryableModelError(
      "AI assistant returned an unreadable response.",
      502,
    );
  }

  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new RetryableModelError(
      "AI assistant returned an empty response.",
      502,
    );
  }

  try {
    const parsed = JSON.parse(rawText) as Partial<GeminiJsonOutput>;
    return {
      reply:
        typeof parsed.reply === "string" && parsed.reply.trim()
          ? parsed.reply.trim()
          : rawText,
      recommendedProductIds: Array.isArray(parsed.recommendedProductIds)
        ? parsed.recommendedProductIds.filter(
            (id): id is string => typeof id === "string",
          )
        : [],
    };
  } catch {
    return {
      reply: rawText.trim(),
      recommendedProductIds: [],
    };
  }
}

async function generateGroundedReply(
  message: string,
  history: AssistantHistoryItem[],
  products: ProductDocument[],
): Promise<GeminiGenerationResult> {
  const apiKey = env.ai.geminiApiKey;
  if (!apiKey) {
    throw new AppError(
      "AI Shopping Assistant is not configured yet. Please add GEMINI_API_KEY to backend/.env.",
      503,
    );
  }

  const contextBlock = buildProductContext(products);
  const contents = [
    ...history.map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.content }],
    })),
    {
      role: "user",
      parts: [
        {
          text: `CUSTOMER_QUERY:\n${message}\n\nRETRIEVED_CATALOGUE_CONTEXT:\n${contextBlock}`,
        },
      ],
    },
  ];

  const requestBody = JSON.stringify({
    systemInstruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }],
    },
    contents,
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 700,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          reply: {
            type: "STRING",
            description: "Grounded, helpful concierge response for the customer.",
          },
          recommendedProductIds: {
            type: "ARRAY",
            items: { type: "STRING" },
            description:
              "Exact product id values from RETRIEVED_CATALOGUE_CONTEXT for recommended items.",
          },
        },
        required: ["reply", "recommendedProductIds"],
      },
    },
  });

  const modelsToTry = Array.from(
    new Set([env.ai.geminiModel, ...GEMINI_FALLBACK_MODELS]),
  );
  const overallStart = performance.now();
  let lastRetryableError: RetryableModelError | null = null;

  for (const [index, model] of modelsToTry.entries()) {
    const remainingBudgetMs =
      GEMINI_TOTAL_BUDGET_MS - (performance.now() - overallStart);
    if (remainingBudgetMs <= 500) {
      break;
    }

    const attemptTimeoutMs = Math.min(
      GEMINI_ATTEMPT_TIMEOUT_MS,
      Math.floor(remainingBudgetMs),
    );

    try {
      const output = await callGeminiModel(
        model,
        apiKey,
        requestBody,
        attemptTimeoutMs,
      );
      return {
        output,
        modelUsed: model,
        attempts: index + 1,
      };
    } catch (error: unknown) {
      if (error instanceof RetryableModelError) {
        lastRetryableError = error;
        console.warn(
          `[assistant] retryable model=${model} status=${error.statusCode} attempt=${index + 1}/${modelsToTry.length}`,
        );
        continue;
      }
      throw error;
    }
  }

  throw new AppError(
    lastRetryableError?.message ||
      "ATELIER Concierge is temporarily busy due to high demand. Please try again shortly.",
    lastRetryableError?.statusCode || 503,
  );
}

export async function runShoppingAssistant(
  input: AssistantChatInput,
): Promise<AssistantChatResult> {
  const totalStart = performance.now();

  const retrievalStart = performance.now();
  const retrievedProducts = await retrieveRelevantProducts(input.message, input.history);
  const retrievalMs = Math.round(performance.now() - retrievalStart);

  const geminiStart = performance.now();
  let generation: GeminiGenerationResult;
  try {
    generation = await generateGroundedReply(input.message, input.history, retrievedProducts);
  } catch (error) {
    const geminiMs = Math.round(performance.now() - geminiStart);
    const totalMs = Math.round(performance.now() - totalStart);
    const statusCode = error instanceof AppError ? error.statusCode : 500;
    console.warn(
      `[assistant] failed status=${statusCode} primaryModel=${env.ai.geminiModel} retrievalMs=${retrievalMs} geminiMs=${geminiMs} totalMs=${totalMs} retrievedCount=${retrievedProducts.length}`,
    );
    throw error;
  }

  const geminiMs = Math.round(performance.now() - geminiStart);
  const totalMs = Math.round(performance.now() - totalStart);
  console.info(
    `[assistant] ok primaryModel=${env.ai.geminiModel} modelUsed=${generation.modelUsed} attempts=${generation.attempts} retrievalMs=${retrievalMs} geminiMs=${geminiMs} totalMs=${totalMs} retrievedCount=${retrievedProducts.length}`,
  );

  const aiOutput = generation.output;

  const retrievedById = new Map(
    retrievedProducts.map((product) => [String(product._id), product]),
  );

  const uniqueValidIds = Array.from(
    new Set(aiOutput.recommendedProductIds.filter((id) => retrievedById.has(id))),
  ).slice(0, MAX_RECOMMENDATIONS);

  const recommendations = uniqueValidIds
    .map((id) => retrievedById.get(id))
    .filter((product): product is ProductDocument => Boolean(product))
    .map(toRecommendationSummary);

  return {
    reply: aiOutput.reply,
    recommendations,
    retrievedCount: retrievedProducts.length,
  };
}
