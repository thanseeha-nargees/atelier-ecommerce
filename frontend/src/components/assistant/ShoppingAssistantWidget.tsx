"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { sendAssistantMessage } from "@/lib/api/assistant";
import { addToCart } from "@/lib/api/cart";
import { getCustomerSession } from "@/lib/auth/storage";
import { formatPrice, getDiscountPercentage } from "@/lib/format";
import type {
  AssistantChatMessage,
  AssistantHistoryItem,
  AssistantRecommendation,
} from "@/types/assistant";

const WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "") ||
  "919999999999";

const WHATSAPP_HREF = `https://wa.me/${WHATSAPP_NUMBER}?text=Hi%20ATELIER%2C%20I%20would%20like%20to%20inquire%20about%20a%20piece.`;

const SUGGESTED_QUESTIONS = [
  "Help me find a handbag",
  "Show me footwear",
  "What products are available under ₹5,000?",
  "Recommend something for my style",
] as const;

const WELCOME_MESSAGE: AssistantChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Welcome to ATELIER. I can help you discover pieces from our active collection—including garments, watches, footwear, bags, beauty, and home objects with live pricing, sizes, and colours.",
};

interface ChatMessageItem extends AssistantChatMessage {
  retryPrompt?: string;
}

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
    if (isOutOfStock || adding) return;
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
    <div className="flex gap-3 rounded-xl border border-[#D8C4A8] bg-[#FBF9F6] p-2.5 shadow-[0_4px_14px_-6px_rgba(61,0,20,0.1)] transition-colors hover:border-[#5A1428]/50">
      <Link
        href={detailHref}
        onClick={onNavigate}
        className="relative h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-[#E8E2DA]"
      >
        {product.image?.secure_url ? (
          <Image
            src={product.image.secure_url}
            alt={product.image.alt || product.name}
            fill
            sizes="64px"
            className="object-cover transition-transform duration-300 hover:scale-105"
          />
        ) : null}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <p className="truncate text-[9px] font-medium uppercase tracking-[0.18em] text-[#615E58]">
            {product.brand
              ? `${product.brand} · ${product.category}`
              : product.category}
          </p>
          <Link
            href={detailHref}
            onClick={onNavigate}
            className="mt-0.5 line-clamp-2 font-serif text-sm leading-snug text-[#1B1C1A] transition-colors hover:text-[#3D0014]"
          >
            {product.name}
          </Link>
        </div>

        <div className="mt-2 flex flex-wrap items-baseline gap-1.5 text-xs">
          {hasDiscount ? (
            <>
              <span className="font-medium text-[#3D0014]">
                {formatPrice(product.discountPrice!)}
              </span>
              <span className="text-[11px] text-[#615E58] line-through">
                {formatPrice(product.price)}
              </span>
            </>
          ) : (
            <span className="font-medium text-[#1B1C1A]">
              {formatPrice(product.price)}
            </span>
          )}
        </div>

        <div className="mt-2 flex items-center gap-2">
          <Link
            href={detailHref}
            onClick={onNavigate}
            className="inline-flex items-center justify-center rounded-md border border-[#D8C4A8] px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-[#3D0014] transition-colors hover:border-[#3D0014] hover:bg-[#E8E2DA]/50"
          >
            View Product
          </Link>
          <button
            type="button"
            disabled={isOutOfStock || adding}
            onClick={() => void handleAddToBag()}
            className="inline-flex items-center justify-center rounded-md bg-[#3D0014] px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-[#FBF9F6] transition-colors hover:bg-[#5A1428] disabled:cursor-not-allowed disabled:bg-[#E8E2DA] disabled:text-[#615E58]"
          >
            {isOutOfStock ? "Sold Out" : adding ? "Adding..." : "Add to Bag"}
          </button>
        </div>

        {feedback ? (
          <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.14em] text-[#5A1428]">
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
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    WELCOME_MESSAGE,
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [serviceAvailable, setServiceAvailable] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  const isAdminRoute = pathname.startsWith("/admin");
  const isProductDetailRoute = /^\/products\/[^/]+$/.test(pathname);

  useEffect(() => {
    if (!isOpen || !scrollContainerRef.current) return;
    scrollContainerRef.current.scrollTop =
      scrollContainerRef.current.scrollHeight;
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 50);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (isAdminRoute) {
    return null;
  }

  async function submitPrompt(
    rawText: string,
    options?: { retryErrorId?: string },
  ) {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading || inFlightRef.current) return;

    inFlightRef.current = true;

    const historyPayload: AssistantHistoryItem[] = messages
      .filter((msg) => msg.id !== "welcome" && !msg.isError)
      .slice(-8)
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

    if (options?.retryErrorId) {
      setMessages((prev) =>
        prev.filter((msg) => msg.id !== options.retryErrorId),
      );
    } else {
      const userMsg: ChatMessageItem = {
        id: `user-${crypto.randomUUID()}`,
        role: "user",
        content: trimmed,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput("");
    }

    setIsLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await sendAssistantMessage({
        message: trimmed,
        history: historyPayload,
        signal: controller.signal,
      });

      setServiceAvailable(true);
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
      setServiceAvailable(false);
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
          retryPrompt: trimmed,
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

  function handleTextareaKeyDown(
    event: ReactKeyboardEvent<HTMLTextAreaElement>,
  ) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitPrompt(input);
    }
  }

  function handleClearChat() {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    setIsLoading(false);
    setServiceAvailable(true);
    setMessages([WELCOME_MESSAGE]);
  }

  const showSuggestions = messages.length <= 1 && !isLoading;

  return (
    <>
      {/* Floating WhatsApp + Concierge Stack */}
      {!isOpen ? (
        <div
          className={`fixed right-6 z-50 flex flex-col items-center gap-3 ${
            isProductDetailRoute ? "bottom-24 lg:bottom-6" : "bottom-6"
          }`}
        >
          <div className="group relative">
            <span
              role="tooltip"
              className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 whitespace-nowrap rounded-full border border-[#E5DACB] bg-[#FAF6F0] px-3 py-1.5 text-xs font-medium text-[#4A2531] opacity-0 shadow-sm transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100"
            >
              Chat on WhatsApp
            </span>
            <a
              href={WHATSAPP_HREF}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat on WhatsApp"
              title="Chat on WhatsApp"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D9CBB8] bg-[#FAF6F0] text-[#4A2531] shadow-md transition-all duration-300 hover:scale-105 hover:border-[#4A2531] hover:bg-[#4A2531] hover:text-[#FAF6F0] focus:outline-none focus:ring-2 focus:ring-[#D8C4A8] focus:ring-offset-2"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12.04 2C6.51 2 2.04 6.47 2.04 12c0 1.77.46 3.49 1.34 5.01L2 22l5.12-1.34A9.96 9.96 0 0 0 12.04 22c5.52 0 10-4.48 10-10S17.56 2 12.04 2Zm5.82 14.12c-.25.7-1.44 1.34-2 1.42-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.07.92 2.22.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.31.4-.45.54-.15.15-.3.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.16 1.37 2.46 1.52.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.34.08.12.08.7-.17 1.4Z" />
              </svg>
            </a>
          </div>

          <div className="group relative">
            <span
              role="tooltip"
              className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#D8C4A8] bg-[#FBF9F6] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-[#3D0014] opacity-0 shadow-sm transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100"
            >
              ATELIER Concierge
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              aria-label="ATELIER Concierge"
              title="ATELIER Concierge"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D8C4A8]/60 bg-[#3D0014] text-[#FBF9F6] shadow-[0_12px_32px_-8px_rgba(61,0,20,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#5A1428] hover:shadow-[0_16px_36px_-8px_rgba(61,0,20,0.55)] focus:outline-none focus:ring-2 focus:ring-[#D8C4A8] focus:ring-offset-2"
            >
              <svg
                className="h-5 w-5 transition-transform duration-300 group-hover:scale-105"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" />
                <path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1" />
              </svg>
            </button>
          </div>
        </div>
      ) : null}

      {/* Floating Concierge Chat Drawer */}
      {isOpen ? (
        <section
          aria-label="ATELIER Concierge"
          className="fixed inset-x-3 bottom-3 z-50 flex h-[min(85dvh,650px)] flex-col overflow-hidden rounded-2xl border border-[#D8C4A8] bg-[#FBF9F6] shadow-[0_24px_60px_-15px_rgba(61,0,20,0.3)] sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[420px]"
        >
          {/* Concierge Header */}
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#5A1428] bg-[#3D0014] px-4 py-3.5 text-[#FBF9F6]">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D8C4A8]/40 bg-[#5A1428] text-[#D8C4A8]">
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.6}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate font-serif text-base tracking-[0.14em] text-[#FBF9F6]">
                    ATELIER CONCIERGE
                  </p>
                  {serviceAvailable ? (
                    <span
                      title="Available"
                      aria-label="Service available"
                      className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 ring-2 ring-emerald-400/25"
                    />
                  ) : null}
                </div>
                <p className="truncate text-[11px] text-[#D8C4A8]">
                  Your personal shopping assistant
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleClearChat}
                aria-label="New conversation"
                title="New conversation"
                className="rounded-md border border-[#D8C4A8]/35 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-[#FBF9F6]/90 transition-colors hover:border-[#D8C4A8] hover:bg-[#5A1428]"
              >
                New Chat
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close concierge"
                title="Close"
                className="rounded-md p-1.5 text-[#FBF9F6]/85 transition-colors hover:bg-[#5A1428] hover:text-[#FBF9F6]"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.6}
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

          {/* Messages Stream */}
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
                  className={`max-w-[88%] whitespace-pre-wrap px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    msg.role === "user"
                      ? "rounded-2xl rounded-tr-sm bg-[#3D0014] text-[#FBF9F6] shadow-sm"
                      : msg.isError
                        ? "rounded-2xl rounded-tl-sm border border-[#3D0014]/25 bg-[#E8E2DA]/70 text-[#3D0014]"
                        : "rounded-2xl rounded-tl-sm border border-[#D8C4A8]/70 bg-[#E8E2DA]/55 text-[#1B1C1A]"
                  }`}
                >
                  {msg.content}

                  {msg.isError && msg.retryPrompt ? (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          void submitPrompt(msg.retryPrompt!, {
                            retryErrorId: msg.id,
                          })
                        }
                        className="rounded-md border border-[#3D0014] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[#3D0014] transition-colors hover:bg-[#3D0014] hover:text-[#FBF9F6]"
                      >
                        Retry
                      </button>
                    </div>
                  ) : null}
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
                <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]">
                  Suggested Prompts
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_QUESTIONS.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => void submitPrompt(question)}
                      className="rounded-full border border-[#D8C4A8] bg-[#FBF9F6] px-3 py-1.5 text-left text-xs text-[#3D0014] transition-colors hover:border-[#3D0014] hover:bg-[#E8E2DA]/55"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {isLoading ? (
              <div className="flex items-start" aria-live="polite">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-[#D8C4A8]/70 bg-[#E8E2DA]/55 px-3.5 py-2.5 text-xs text-[#615E58]">
                  <span className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#3D0014] [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#3D0014] [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#3D0014]" />
                  </span>
                  <span>Consulting the ATELIER catalogue...</span>
                </div>
              </div>
            ) : null}
          </div>

          {/* Message Composer */}
          <form
            onSubmit={handleFormSubmit}
            className="shrink-0 border-t border-[#D8C4A8] bg-[#FBF9F6] px-3 py-3"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Ask about our collection..."
                maxLength={1000}
                disabled={isLoading}
                aria-label="Ask about our collection"
                className="max-h-24 min-h-[38px] min-w-0 flex-1 resize-none rounded-xl border border-[#D8C4A8] bg-[#E8E2DA]/30 px-3 py-2 text-xs leading-relaxed text-[#1B1C1A] placeholder:text-[#615E58] focus:border-[#3D0014] focus:bg-[#FBF9F6] focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                aria-label="Send message"
                className="inline-flex h-[38px] shrink-0 items-center justify-center rounded-xl bg-[#3D0014] px-4 text-[10px] font-medium uppercase tracking-[0.18em] text-[#FBF9F6] transition-colors hover:bg-[#5A1428] disabled:cursor-not-allowed disabled:bg-[#E8E2DA] disabled:text-[#615E58]"
              >
                Send
              </button>
            </div>
            {input.length > 850 ? (
              <p className="mt-1 text-right text-[10px] text-[#615E58]">
                {input.length}/1000
              </p>
            ) : null}
          </form>
        </section>
      ) : null}
    </>
  );
}
