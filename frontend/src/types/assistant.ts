import type { ProductCategory } from "./product";

export interface AssistantRecommendation {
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

export interface AssistantHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  recommendations?: AssistantRecommendation[];
  isError?: boolean;
}

export interface AssistantChatResponse {
  success: boolean;
  data: {
    reply: string;
    recommendations: AssistantRecommendation[];
    retrievedCount: number;
  };
}
