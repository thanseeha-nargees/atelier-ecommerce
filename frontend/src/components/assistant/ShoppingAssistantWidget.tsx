"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { sendAssistantMessage } from "@/lib/api/assistant";
import { addToCart } from "@/lib/api/cart";
import { getCustomerSession } from "@/lib/auth/storage";
import { formatPrice, getDiscountPercentage } from "@/lib/format";
import type {
  AssistantChatMessage,
  AssistantHistoryItem,
  AssistantRecommendation,
} from "@/types/assistant";

const SUGGESTED_QUESTIONS = [
  "Show me linen or cotton shirts",
  "Compare your watches and prices",
  "Footwear available in size 9",
  "Bags under ₹3,500",
] as const;

const WELCOME_MESSAGE: AssistantChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Welcome to ATELIER. I can help you explore our active collection across Clothing, Watches, Footwear, Home & Living, Beauty Products, and Bags—including live pricing, sizes, colours, and comparisons.",
};

function RecommendationCard({
  product,
  onNavigate,
}: {
  product: AssistantRecommendation;
  onNavigate: () => void;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const discountPercent = getDiscountPercentage(
    product.price,
    product.discountPrice,
  );
  const hasDiscount =
    discountPercent !== null && product.discountPrice !== undefined;
  const detailHref = `/products/${encodeURIComponent(product.slug)}`;
  const isOutOfStock = product.stock <= 0;

  async function handleAddToBag() {
    const session = getCustomerSession();
    const defaultColor = product.colors[0]?.name;
    const defaultSize = product.sizes[0];

    if (!session) {
      const query = new URLSearchParams({
        pendingAction: "cart",
        productId: product._id,
        qty: "1",
      });
      if (defaultColor) query.set("color", defaultColor);
      if (defaultSize) query.set("size", defaultSize);

      const returnUrl = `/products/${encodeURIComponent(product.slug)}?${query.toString()}`;
      onNavigate();
      router.push(`/login?redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }

    setAdding(true);
    setFeedback(null);

    try {
      await addToCart(session.token, {
        productId: product._id,
        quantity: 1,
        color: defaultColor,
        size: defaultSize,
      });
      setFeedback("Added to Bag");
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : "Unable to add");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="flex gap-3 border border-hairline bg-background p-2.5">
      <Link
        href={detailHref}
        onClick={onNavigate}
        className="relative h-20 w-16 shrink-0 overflow-hidden bg-surface"
      >
        {product.image?.secure_url ? (
          <Image
            src={product.image.secure_url}
            alt={product.image.alt || product.name}
            fill
            sizes="64px"
            className="object-cover"
          />
        ) : null}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <p className="truncate text-[9px] font-medium uppercase tracking-[0.18em] text-warm-taupe">
            {product.brand
              ? `${product.brand} · ${product.category}`
              : product.category}
          </p>
          <Link
            href={detailHref}
            onClick={onNavigate}
            className="mt-0.5 line-clamp-2 font-serif text-sm leading-snug text-foreground transition-colors hover:text-muted-brown"
          >
            {product.name}
          </Link>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-1.5 text-xs">
            {hasDiscount ? (
              <>
                <span className="font-medium text-foreground">
                  {formatPrice(product.discountPrice!)}
                </span>
                <span className="text-[11px] text-warm-taupe line-through">
                  {formatPrice(product.price)}
                </span>
              </>
            ) : (
              <span className="font-medium text-foreground">
                {formatPrice(product.price)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={isOutOfStock || adding}
            onClick={handleAddToBag}
            className="shrink-0 border border-foreground px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-foreground transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:border-hairline disabled:text-warm-taupe"
          >
            {isOutOfStock ? "Sold Out" : adding ? "Adding..." : "Add to Bag"}
          </button>
        </div>

        {feedback ? (
          <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-muted-brown">
            {feedback}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function ShoppingAssistantWidget() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<AssistantChatMessage[]>([
    WELCOME_MESSAGE,
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  const isAdminRoute = pathname.startsWith("/admin");

  useEffect(() => {
    if (!isOpen || !scrollContainerRef.current) return;
    scrollContainerRef.current.scrollTop =
      scrollContainerRef.current.scrollHeight;
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (isAdminRoute) {
    return null;
  }

  async function submitPrompt(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading || inFlightRef.current) return;

    inFlightRef.current = true;
    const userMsg: AssistantChatMessage = {
      id: `user-${crypto.randomUUID()}`,
      role: "user",
      content: trimmed,
    };

    const historyPayload: AssistantHistoryItem[] = messages
      .filter((msg) => msg.id !== "welcome" && !msg.isError)
      .slice(-8)
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await sendAssistantMessage({
        message: trimmed,
        history: historyPayload,
        signal: controller.signal,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${crypto.randomUUID()}`,
          role: "assistant",
          content: result.reply,
          recommendations: result.recommendations,
        },
      ]);
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      const errMessage =
        error instanceof Error
          ? error.message
          : "Unable to reach the ATELIER concierge right now.";
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${crypto.randomUUID()}`,
          role: "assistant",
          content: errMessage,
          isError: true,
        },
      ]);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      inFlightRef.current = false;
      setIsLoading(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitPrompt(input);
  }

  function handleClearChat() {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    setIsLoading(false);
    setMessages([WELCOME_MESSAGE]);
  }

  const showSuggestions = messages.length <= 1 && !isLoading;

  return (
    <>
      {/* Floating Storefront Trigger Button */}
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open ATELIER Shopping Concierge"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 border border-foreground bg-foreground px-4 py-3 text-background shadow-lg transition-all hover:bg-muted-brown hover:border-muted-brown sm:bottom-7 sm:right-7 sm:px-5"
        >
          <svg
            className="h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z"
            />
          </svg>
          <span className="text-[11px] font-medium uppercase tracking-[0.2em]">
            ATELIER Concierge
          </span>
        </button>
      ) : null}

      {/* Responsive Chat Panel */}
      {isOpen ? (
        <section
          aria-label="ATELIER Shopping Concierge"
          className="fixed inset-x-3 bottom-3 z-50 flex h-[min(82vh,620px)] flex-col border border-hairline bg-background shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[410px]"
        >
          {/* Header */}
          <header className="flex items-center justify-between border-b border-hairline bg-surface/70 px-4 py-3.5">
            <div>
              <p className="font-serif text-lg tracking-wide text-foreground">
                ATELIER Concierge
              </p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-warm-taupe">
                Live Catalogue Assistant
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleClearChat}
                className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-brown transition-colors hover:text-foreground"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close concierge"
                className="p-1 text-foreground transition-colors hover:text-muted-brown"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          </header>

          {/* Messages */}
          <div
            ref={scrollContainerRef}
            className="flex-1 space-y-4 overflow-y-auto px-4 py-4"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[88%] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-foreground text-background"
                      : msg.isError
                        ? "border border-foreground/25 bg-surface text-foreground"
                        : "border border-hairline bg-surface/60 text-foreground"
                  }`}
                >
                  {msg.content}
                </div>

                {msg.recommendations && msg.recommendations.length > 0 ? (
                  <div className="mt-2.5 w-full space-y-2">
                    {msg.recommendations.map((product) => (
                      <RecommendationCard
                        key={product._id}
                        product={product}
                        onNavigate={() => setIsOpen(false)}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            ))}

            {showSuggestions ? (
              <div className="space-y-2 pt-1">
                <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                  Suggested Questions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_QUESTIONS.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => void submitPrompt(question)}
                      className="border border-hairline bg-surface/50 px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:border-foreground hover:bg-surface"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {isLoading ? (
              <div className="flex items-start">
                <div className="border border-hairline bg-surface/60 px-3.5 py-2.5 text-xs tracking-wide text-muted-brown">
                  Consulting the ATELIER catalogue...
                </div>
              </div>
            ) : null}
          </div>

          {/* Input */}
          <form
            onSubmit={handleFormSubmit}
            className="flex items-center gap-2 border-t border-hairline bg-background px-3 py-3"
          >
            <input
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about pieces, prices, sizes..."
              maxLength={1000}
              disabled={isLoading}
              className="min-w-0 flex-1 border border-hairline bg-surface/30 px-3 py-2 text-xs text-foreground placeholder:text-warm-taupe focus:border-foreground focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="shrink-0 bg-foreground px-4 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-background transition-colors hover:bg-muted-brown disabled:cursor-not-allowed disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </section>
      ) : null}
    </>
  );
}
