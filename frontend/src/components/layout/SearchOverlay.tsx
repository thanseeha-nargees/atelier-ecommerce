"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type RefObject, useEffect, useRef, useState } from "react";
import { fetchProducts } from "@/lib/api/products";
import { formatPrice, getDiscountPercentage } from "@/lib/format";
import type { Product } from "@/types/product";

interface SearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

export function SearchOverlay({
  isOpen,
  onClose,
  triggerRef,
}: SearchOverlayProps) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [totalResults, setTotalResults] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const trimmedQuery = query.trim();

  useEffect(() => {
    if (!isOpen) return;

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        !(triggerRef?.current && triggerRef.current.contains(target))
      ) {
        onClose();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, triggerRef]);

  useEffect(() => {
    if (!isOpen || !trimmedQuery) return;

    const controller = new AbortController();
    const debounceTimer = window.setTimeout(async () => {
      try {
        const response = await fetchProducts(
          { search: trimmedQuery, limit: 6 },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setResults(response.data);
        setTotalResults(response.pagination.total);
        setIsLoading(false);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        setResults([]);
        setTotalResults(0);
        setError(
          err instanceof Error
            ? err.message
            : "Unable to search the collection right now.",
        );
        setIsLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(debounceTimer);
      controller.abort();
    };
  }, [isOpen, trimmedQuery, retryTick]);

  if (!isOpen) {
    return null;
  }

  function handleQueryChange(nextValue: string) {
    setQuery(nextValue);
    if (!nextValue.trim()) {
      setResults([]);
      setTotalResults(0);
      setIsLoading(false);
      setError(null);
    } else {
      setIsLoading(true);
      setError(null);
    }
  }

  function handleClear() {
    setQuery("");
    setResults([]);
    setTotalResults(0);
    setError(null);
    setIsLoading(false);
    inputRef.current?.focus();
  }

  function handleRetry() {
    setIsLoading(true);
    setError(null);
    setRetryTick((tick) => tick + 1);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmedQuery) return;
    onClose();
    router.push(`/products?search=${encodeURIComponent(trimmedQuery)}`);
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-50 mx-auto flex max-w-7xl justify-end px-4 sm:px-6 lg:px-10">
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Search the collection"
        className="pointer-events-auto mt-1.5 w-full rounded-xl border border-[#D9CBB8] bg-[#FAF6F0] p-4 shadow-[0_14px_36px_-10px_rgba(61,0,20,0.16)] sm:w-[360px]"
      >
        {/* Compact Search Input Bar */}
        <form onSubmit={handleSubmit}>
          <div className="flex items-center gap-2 border-b border-[#D9CBB8] pb-2 transition-colors focus-within:border-[#3D0014]">
            <svg
              className="h-4 w-4 shrink-0 text-[#5A1428]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="m20 20-3.5-3.5" />
            </svg>

            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(event) => handleQueryChange(event.target.value)}
              placeholder="Search the collection..."
              aria-label="Search the collection"
              className="w-full bg-transparent text-sm text-[#1B1C1A] placeholder:text-[#615E58]/80 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />

            {query.length > 0 ? (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear search"
                className="shrink-0 px-1.5 py-0.5 text-[10px] uppercase tracking-[0.18em] text-[#615E58] transition-colors hover:text-[#3D0014]"
              >
                Clear
              </button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              title="Close search"
              className="shrink-0 p-1 text-[#5A1428] transition-opacity hover:opacity-70"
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
        </form>

        {/* Dropdown Results / States */}
        <div className="mt-2.5 max-h-[300px] overflow-y-auto pr-0.5">
          {!trimmedQuery ? (
            <div className="flex flex-wrap items-center justify-between gap-2 py-0.5">
              <p className="text-[11px] text-[#615E58]">
                Search pieces from the ATELIER collection.
              </p>
              <Link
                href="/products"
                onClick={onClose}
                className="text-[10px] uppercase tracking-[0.16em] text-[#3D0014] underline underline-offset-4 transition-opacity hover:opacity-75"
              >
                Browse Full Collection
              </Link>
            </div>
          ) : isLoading ? (
            <div className="space-y-2" aria-live="polite">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#615E58]">
                Searching...
              </p>
              <div className="space-y-1.5">
                {[0, 1, 2].map((slot) => (
                  <div
                    key={slot}
                    className="flex items-center gap-3 border border-[#E8E2DA] bg-[#FBF9F6] p-2"
                  >
                    <div className="h-12 w-10 shrink-0 animate-pulse bg-[#E8E2DA]" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-2/3 animate-pulse bg-[#E8E2DA]" />
                      <div className="h-3 w-16 animate-pulse bg-[#E8E2DA]" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 border border-[#D8C4A8] bg-[#E8E2DA]/40 px-3 py-2.5"
            >
              <p className="text-xs text-[#3D0014]">{error}</p>
              <button
                type="button"
                onClick={handleRetry}
                className="shrink-0 rounded-md border border-[#3D0014] px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-[#3D0014] transition-colors hover:bg-[#3D0014] hover:text-[#FBF9F6]"
              >
                Retry
              </button>
            </div>
          ) : results.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 py-2">
              <p className="text-xs text-[#615E58]">
                No pieces found for &ldquo;{trimmedQuery}&rdquo;.
              </p>
              <Link
                href="/products"
                onClick={onClose}
                className="text-[10px] uppercase tracking-[0.18em] text-[#3D0014] underline underline-offset-4 transition-opacity hover:opacity-75"
              >
                Browse Full Collection
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="space-y-1.5">
                {results.map((product) => {
                  const primaryImage = product.images[0];
                  const discountPercent = getDiscountPercentage(
                    product.price,
                    product.discountPrice,
                  );
                  const hasDiscount =
                    discountPercent !== null &&
                    product.discountPrice !== undefined;
                  const displayPrice = hasDiscount
                    ? product.discountPrice!
                    : product.price;

                  return (
                    <Link
                      key={product._id}
                      href={`/products/${encodeURIComponent(product.slug)}`}
                      onClick={onClose}
                      className="group flex items-center gap-3 border border-transparent px-2 py-1.5 transition-colors hover:border-[#E8E2DA] hover:bg-[#E8E2DA]/35"
                    >
                      <div className="relative h-12 w-10 shrink-0 overflow-hidden bg-[#E8E2DA]">
                        {primaryImage?.secure_url ? (
                          <Image
                            src={primaryImage.secure_url}
                            alt={primaryImage.alt || product.name}
                            fill
                            sizes="40px"
                            className="object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : null}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate font-serif text-sm text-[#1B1C1A] transition-colors group-hover:text-[#3D0014]">
                          {product.name}
                        </p>
                        <p className="truncate text-[10px] uppercase tracking-[0.16em] text-[#615E58]">
                          {product.category}
                        </p>
                      </div>

                      <div className="shrink-0 text-right text-xs">
                        <span className="font-medium text-[#3D0014]">
                          {formatPrice(displayPrice)}
                        </span>
                        {hasDiscount ? (
                          <span className="ml-1.5 text-[11px] text-[#615E58] line-through">
                            {formatPrice(product.price)}
                          </span>
                        ) : null}
                      </div>
                    </Link>
                  );
                })}
              </div>

              <div className="flex items-center justify-between border-t border-[#E8E2DA] pt-2">
                <span className="text-[11px] text-[#615E58]">
                  {results.length} of {totalResults}{" "}
                  {totalResults === 1 ? "piece" : "pieces"}
                </span>
                <Link
                  href={`/products?search=${encodeURIComponent(trimmedQuery)}`}
                  onClick={onClose}
                  className="text-[10px] uppercase tracking-[0.18em] text-[#3D0014] underline underline-offset-4 transition-opacity hover:opacity-75"
                >
                  Browse Full Collection
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
