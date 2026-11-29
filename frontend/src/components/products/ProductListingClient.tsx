"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addToCart } from "@/lib/api/cart";
import { fetchProducts } from "@/lib/api/products";
import {
  addToWishlist,
  fetchWishlist,
  removeFromWishlist,
} from "@/lib/api/wishlist";
import { getCustomerSession } from "@/lib/auth/storage";
import { ATELIER_CATEGORIES } from "@/lib/categories";
import { formatPrice, getDiscountPercentage } from "@/lib/format";
import { useCanHover } from "@/lib/hooks/useCanHover";
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
  type ProductSortOption,
} from "@/types/product";

const INITIAL_VISIBLE_COUNT = 8;
const LOAD_MORE_STEP = 8;

type ListingSortValue = "featured" | ProductSortOption;

const SORT_OPTIONS: ReadonlyArray<{ value: ListingSortValue; label: string }> = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
];

function isValidCategory(value: string | null): value is ProductCategory {
  return value !== null && (PRODUCT_CATEGORIES as readonly string[]).includes(value);
}

function toBackendSort(sort: ListingSortValue): ProductSortOption {
  return sort === "featured" ? "newest" : sort;
}

function EditorialProductCard({
  product,
  isWishlisted,
  onToggleWishlist,
  isLcp = false,
  isAboveFold = false,
  index = 0,
}: {
  product: Product;
  isWishlisted: boolean;
  onToggleWishlist: (product: Product) => Promise<void>;
  isLcp?: boolean;
  isAboveFold?: boolean;
  index?: number;
}) {
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const canHover = useCanHover();
  const [isHovered, setIsHovered] = useState(false);
  const [hasHovered, setHasHovered] = useState(false);
  const [selectedColor, setSelectedColor] = useState<string | undefined>(
    product.colors[0]?.name,
  );
  const [selectedSize, setSelectedSize] = useState<string | undefined>(
    product.sizes[0],
  );
  const [isAdding, setIsAdding] = useState(false);
  const [isTogglingWishlist, setIsTogglingWishlist] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const matchedImage = selectedColor
    ? product.images.find(
        (img) => img.color?.trim().toLowerCase() === selectedColor.toLowerCase(),
      )
    : undefined;
  const primaryImage = matchedImage ?? product.images[0];
  const secondaryImage = product.images.find(
    (img) => img.public_id !== primaryImage?.public_id,
  );

  const discountPercent = getDiscountPercentage(
    product.price,
    product.discountPrice,
  );
  const hasDiscount =
    discountPercent !== null && product.discountPrice !== undefined;
  const detailHref = `/products/${encodeURIComponent(product.slug)}`;
  const isOutOfStock = product.stock <= 0;

  async function handleQuickAdd() {
    if (isOutOfStock) return;
    const session = getCustomerSession();

    if (!session) {
      const query = new URLSearchParams({
        pendingAction: "cart",
        productId: product._id,
        qty: "1",
      });
      if (selectedColor) query.set("color", selectedColor);
      if (selectedSize) query.set("size", selectedSize);

      const returnUrl = `/products/${encodeURIComponent(product.slug)}?${query.toString()}`;
      router.push(`/login?redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }

    setIsAdding(true);
    setFeedback(null);
    try {
      await addToCart(session.token, {
        productId: product._id,
        quantity: 1,
        color: selectedColor,
        size: selectedSize,
      });
      setFeedback("Added to Bag");
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : "Unable to add");
    } finally {
      setIsAdding(false);
    }
  }

  async function handleWishlistClick() {
    if (isTogglingWishlist) return;
    setIsTogglingWishlist(true);
    try {
      await onToggleWishlist(product);
    } finally {
      setIsTogglingWishlist(false);
    }
  }

  const enableHoverMotion = canHover && !prefersReducedMotion;
  const revealDelay = canHover ? Math.min(index, 3) * 0.045 : Math.min(index % 2, 1) * 0.05;

  return (
    <motion.article
      initial={
        prefersReducedMotion ? false : { opacity: 0, y: 22, scale: 0.96 }
      }
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: "some" }}
      whileHover={enableHoverMotion ? { y: -5 } : undefined}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
      transition={{
        duration: 0.45,
        delay: prefersReducedMotion ? 0 : revealDelay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className="group flex flex-col"
    >
      <div
        onMouseEnter={
          canHover
            ? () => {
                setIsHovered(true);
                setHasHovered(true);
              }
            : undefined
        }
        onMouseLeave={canHover ? () => setIsHovered(false) : undefined}
        className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-[#E5DACB]/60 bg-surface"
      >
        <Link href={detailHref} className="relative block h-full w-full">
          {primaryImage?.secure_url ? (
            <motion.div
              initial={isLcp || prefersReducedMotion ? false : { scale: 1.05 }}
              whileInView={{ scale: 1 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="relative h-full w-full"
            >
              <Image
                src={primaryImage.secure_url}
                alt={primaryImage.alt || product.name}
                fill
                preload={isLcp}
                loading={isAboveFold ? "eager" : "lazy"}
                sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw"
                className={`object-cover transition-[transform,opacity] duration-700 ease-out ${
                  canHover && secondaryImage?.secure_url
                    ? "opacity-100 group-hover:scale-105 group-hover:opacity-0"
                    : canHover
                      ? "group-hover:scale-105"
                      : ""
                }`}
              />
            </motion.div>
          ) : null}
          {canHover && hasHovered && secondaryImage?.secure_url ? (
            <Image
              src={secondaryImage.secure_url}
              alt={secondaryImage.alt || `${product.name} alternate view`}
              fill
              sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw"
              className="object-cover opacity-0 transition-[transform,opacity] duration-700 ease-out group-hover:scale-105 group-hover:opacity-100"
            />
          ) : null}
        </Link>

        {hasDiscount ? (
          <span className="absolute left-2.5 top-2.5 bg-burgundy px-2 py-0.5 text-[9px] font-medium uppercase tracking-[0.18em] text-white sm:left-3 sm:top-3 sm:px-2.5 sm:py-1 sm:text-[10px]">
            -{discountPercent}%
          </span>
        ) : null}

        <motion.button
          type="button"
          whileHover={enableHoverMotion ? { scale: 1.15 } : undefined}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.85 }}
          onClick={handleWishlistClick}
          disabled={isTogglingWishlist}
          aria-label={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
          title={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
          className="absolute right-2.5 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-md border border-hairline/80 bg-background/95 text-burgundy transition-colors hover:bg-burgundy hover:text-white disabled:opacity-60 sm:right-3 sm:top-3 lg:bg-background/90 lg:backdrop-blur-sm"
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill={isWishlisted ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 20.5s-7.5-4.7-9.5-9A5.4 5.4 0 0 1 12 6.4a5.4 5.4 0 0 1 9.5 5.1c-2 4.3-9.5 9-9.5 9Z"
            />
          </svg>
        </motion.button>

        <AnimatePresence>
          {canHover && isHovered && product.sizes.length > 0 ? (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { y: "100%" }}
              animate={{ y: 0, opacity: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { y: "100%" }}
              transition={{
                duration: prefersReducedMotion ? 0.1 : 0.3,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="absolute inset-x-0 bottom-0 z-10 border-t border-[#D8C4A8]/70 bg-[#FAF6F0]/95 px-2.5 py-2 backdrop-blur-sm"
            >
              <div className="flex flex-wrap items-center justify-center gap-1">
                {product.sizes.slice(0, 5).map((size) => {
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setSelectedSize(size);
                      }}
                      className={`rounded px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] transition-colors ${
                        active
                          ? "bg-[#3D0014] text-[#FBF9F6]"
                          : "text-[#4A2531] hover:bg-[#E8E2DA]"
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="mt-3 flex flex-1 flex-col">
        <Link href={detailHref} className="block">
          <p className="truncate text-[10px] font-medium uppercase tracking-[0.18em] text-warm-taupe">
            {product.brand ? `${product.brand} · ${product.category}` : product.category}
          </p>
          <h2 className="mt-1 line-clamp-2 font-serif text-[15px] font-normal leading-snug text-foreground transition-colors group-hover:text-burgundy sm:text-base">
            {product.name}
          </h2>
        </Link>

        <div className="mt-1.5 flex flex-wrap items-baseline gap-2 text-xs sm:text-[13px]">
          {hasDiscount ? (
            <>
              <span className="font-medium text-burgundy">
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

        {/* Colour Swatches (when available) */}
        {product.colors.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {product.colors.slice(0, 5).map((color) => {
              const active = selectedColor === color.name;
              return (
                <button
                  key={color.name}
                  type="button"
                  onClick={() => setSelectedColor(color.name)}
                  aria-label={`Select colour ${color.name}`}
                  title={color.name}
                  className={`h-4 w-4 rounded-full border transition-transform ${
                    active
                      ? "scale-110 border-burgundy ring-1 ring-burgundy ring-offset-1"
                      : "border-foreground/25 hover:scale-105"
                  }`}
                  style={{ backgroundColor: color.hex }}
                />
              );
            })}
          </div>
        ) : null}

        {/* Size Selector (when available) */}
        {product.sizes.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {product.sizes.slice(0, 5).map((size) => {
              const active = selectedSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => setSelectedSize(size)}
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] uppercase tracking-[0.1em] transition-colors ${
                    active
                      ? "border-burgundy bg-burgundy text-white"
                      : "border-hairline bg-background text-muted-brown hover:border-burgundy hover:text-burgundy"
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="mt-auto pt-3">
          <button
            type="button"
            disabled={isOutOfStock || isAdding}
            onClick={() => void handleQuickAdd()}
            className="w-full rounded-md border border-[#C8B8A6] bg-transparent px-3 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[#4A2531] transition-colors hover:border-burgundy hover:bg-burgundy hover:text-white disabled:cursor-not-allowed disabled:border-hairline disabled:text-warm-taupe"
          >
            {isOutOfStock
              ? "Out of Stock"
              : isAdding
                ? "Adding..."
                : feedback ?? "Quick Add"}
          </button>
        </div>
      </div>
    </motion.article>
  );
}

export function ProductListingClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlSearch = searchParams.get("search") ?? "";
  const rawCategory = searchParams.get("category");
  const urlCategory = isValidCategory(rawCategory) ? rawCategory : undefined;

  const [sortOption, setSortOption] = useState<ListingSortValue>("featured");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);
  const backendSort = toBackendSort(sortOption);

  useEffect(() => {
    if (!sortMenuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        sortMenuRef.current &&
        !sortMenuRef.current.contains(event.target as Node)
      ) {
        setSortMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSortMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [sortMenuOpen]);

  const activeSortLabel =
    SORT_OPTIONS.find((option) => option.value === sortOption)?.label ??
    "Featured";

  const [reloadTick, setReloadTick] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [catalogue, setCatalogue] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());

  // Grid UI State
  const [gridDensity, setGridDensity] = useState<"compact" | "editorial">("compact");
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);

  const updateQueryParams = useCallback(
    (updates: {
      category?: ProductCategory | null;
    }) => {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("page");

      if (updates.category !== undefined) {
        if (updates.category) next.set("category", updates.category);
        else next.delete("category");
      }

      const queryString = next.toString();
      router.replace(queryString ? `/products?${queryString}` : "/products", {
        scroll: false,
      });
    },
    [router, searchParams],
  );

  // Fetch active catalogue once (and on sort/reload) to power real dynamic categories & products
  useEffect(() => {
    const controller = new AbortController();

    fetchProducts({ sort: backendSort, page: 1, limit: 50 }, controller.signal)
      .then((res) => {
        const valid = res.data.filter(
          (item) => item.isActive && item.images[0]?.secure_url,
        );
        setCatalogue(valid);
        setError(null);
        setLoaded(true);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load products right now.",
        );
        setLoaded(true);
      });

    return () => controller.abort();
  }, [backendSort, reloadTick]);

  // Sync wishlist IDs for logged-in customer
  useEffect(() => {
    const session = getCustomerSession();
    if (!session) return;

    const controller = new AbortController();
    fetchWishlist(session.token, controller.signal)
      .then((data) => {
        setWishlistIds(new Set(data.products.map((item) => item._id)));
      })
      .catch(() => {
        // Non-critical
      });

    return () => controller.abort();
  }, []);

  // Derive active categories from actual MongoDB catalogue
  const activeCategoryTabs = useMemo(() => {
    const counts = new Map<ProductCategory, number>();
    for (const product of catalogue) {
      counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
    }
    return PRODUCT_CATEGORIES.filter((cat) => counts.has(cat)).map((cat) => ({
      name: cat,
      count: counts.get(cat) ?? 0,
    }));
  }, [catalogue]);

  const filteredProducts = useMemo(() => {
    const searchLower = urlSearch.trim().toLowerCase();

    return catalogue.filter((product) => {
      if (urlCategory && product.category !== urlCategory) return false;
      if (searchLower) {
        const hay = `${product.name} ${product.brand ?? ""} ${product.category}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });
  }, [catalogue, urlCategory, urlSearch]);

  const displayedProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount],
  );

  const activeCategoryMeta = urlCategory
    ? ATELIER_CATEGORIES.find((c) => c.name === urlCategory)
    : undefined;

  const hasActiveRouteScope = Boolean(urlCategory || urlSearch.trim());

  function handleResetView() {
    setVisibleCount(INITIAL_VISIBLE_COUNT);
    router.replace("/products", { scroll: false });
  }

  async function handleToggleWishlist(product: Product) {
    const session = getCustomerSession();
    if (!session) {
      const returnUrl = `/products/${encodeURIComponent(product.slug)}?pendingAction=wishlist&productId=${encodeURIComponent(product._id)}`;
      router.push(`/login?redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }

    const currentlySaved = wishlistIds.has(product._id);
    const updated = currentlySaved
      ? await removeFromWishlist(session.token, product._id)
      : await addToWishlist(session.token, product._id);

    setWishlistIds(new Set(updated.products.map((item) => item._id)));
  }

  const firstSplit = displayedProducts.slice(0, 4);
  const secondSplit = displayedProducts.slice(4);
  const progressPercent =
    filteredProducts.length > 0
      ? Math.round((displayedProducts.length / filteredProducts.length) * 100)
      : 0;

  return (
    <div className="bg-background">
      {/* Editorial Category Header */}
      <section className="bg-background px-4 pb-3 pt-8 sm:px-6 lg:px-10 lg:pb-3 lg:pt-12">
        <div className="mx-auto max-w-7xl">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-warm-taupe"
          >
            <Link href="/" className="transition-colors hover:text-burgundy">
              Home
            </Link>
            <span>/</span>
            {urlCategory ? (
              <>
                <Link
                  href="/products"
                  className="transition-colors hover:text-burgundy"
                >
                  Shop All
                </Link>
                <span>/</span>
                <span className="text-burgundy">{urlCategory}</span>
              </>
            ) : (
              <span className="text-burgundy">Shop All</span>
            )}
          </nav>

          <div className="mt-5 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <h1 className="font-serif text-4xl font-normal tracking-tight text-foreground sm:text-5xl lg:text-[54px]">
                {urlCategory ?? "The ATELIER Collection"}
              </h1>
              {activeCategoryMeta?.tagline ? (
                <p className="mt-3 text-sm leading-7 text-muted-brown sm:text-base">
                  {activeCategoryMeta.tagline}
                </p>
              ) : (
                <p className="mt-3 text-sm leading-7 text-muted-brown sm:text-base">
                  Browse active pieces across our six curated departments—from
                  tailored apparel and horology to home living.
                </p>
              )}
            </div>

            {loaded && !error ? (
              <p className="shrink-0 text-[11px] font-medium uppercase tracking-[0.22em] text-burgundy">
                {filteredProducts.length}{" "}
                {filteredProducts.length === 1 ? "Piece" : "Pieces"}
              </p>
            ) : null}
          </div>

          {/* Horizontal Category Navigation */}
          <div className="mt-8 flex items-center gap-2.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setVisibleCount(INITIAL_VISIBLE_COUNT);
                updateQueryParams({ category: null });
              }}
              className={`shrink-0 rounded-md border px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors ${
                !urlCategory
                  ? "border-burgundy bg-burgundy text-white"
                  : "border-hairline bg-background text-foreground hover:border-burgundy hover:text-burgundy"
              }`}
            >
              Shop All ({catalogue.length})
            </button>

            {activeCategoryTabs.map((tab) => {
              const active = urlCategory === tab.name;
              return (
                <button
                  key={tab.name}
                  type="button"
                  onClick={() => {
                    setVisibleCount(INITIAL_VISIBLE_COUNT);
                    updateQueryParams({ category: tab.name });
                  }}
                  className={`shrink-0 rounded-md border px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors ${
                    active
                      ? "border-burgundy bg-burgundy text-white"
                      : "border-hairline bg-background text-foreground hover:border-burgundy hover:text-burgundy"
                  }`}
                >
                  {tab.name} ({tab.count})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Sticky Grid & Sort Bar (sits cleanly below sticky h-20 Header) */}
      <div className="sticky top-20 z-30 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-3 px-4 pb-3 pt-2 sm:justify-between sm:px-6 lg:px-10">
          {/* Left: Grid Layout Toggle */}
          <div
            role="group"
            aria-label="Grid layout toggle"
            className="hidden items-center gap-1 rounded-md border border-hairline bg-background p-0.5 sm:inline-flex"
          >
            <button
              type="button"
              onClick={() => setGridDensity("compact")}
              aria-label="Standard multi-column grid"
              className={`rounded px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.16em] transition-colors ${
                gridDensity === "compact"
                  ? "bg-burgundy text-white"
                  : "text-muted-brown hover:text-burgundy"
              }`}
            >
              4-Col
            </button>
            <button
              type="button"
              onClick={() => setGridDensity("editorial")}
              aria-label="Wide editorial 2-column grid"
              className={`rounded px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.16em] transition-colors ${
                gridDensity === "editorial"
                  ? "bg-burgundy text-white"
                  : "text-muted-brown hover:text-burgundy"
              }`}
            >
              2-Col
            </button>
          </div>

          {/* Right: Pill Sort Dropdown */}
          <div ref={sortMenuRef} className="relative">
            <button
              id="product-sort"
              type="button"
              onClick={() => setSortMenuOpen((open) => !open)}
              aria-haspopup="listbox"
              aria-expanded={sortMenuOpen}
              aria-label={`Sort products: ${activeSortLabel}`}
              className="inline-flex items-center gap-3 rounded-full border border-[#D9CBB8] bg-[#FAF6F0] px-6 py-3 text-[11px] font-medium uppercase tracking-[0.1em] text-[#4A2531] transition-colors duration-200 hover:border-[#4A2531]/60 hover:bg-[#FCF9F5] focus:border-[#4A2531] focus:outline-none"
            >
              <span>{activeSortLabel}</span>
              <svg
                className={`h-3.5 w-3.5 shrink-0 text-[#4A2531] transition-transform duration-200 ${
                  sortMenuOpen ? "rotate-180" : ""
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m6 9 6 6 6-6"
                />
              </svg>
            </button>

            {sortMenuOpen ? (
              <div
                role="listbox"
                aria-label="Sort options"
                className="absolute right-0 top-full z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-[#E5DACB] bg-[#FCF9F5] py-2 shadow-lg"
              >
                {SORT_OPTIONS.map((option) => {
                  const isSelected = sortOption === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setSortOption(option.value);
                        setSortMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-4 px-5 py-3 text-left text-sm transition-colors duration-150 hover:bg-[#FAF6F0] ${
                        isSelected
                          ? "font-medium text-[#4A2531]"
                          : "font-normal text-[#5C4B50]"
                      }`}
                    >
                      <span>{option.label}</span>
                      <span
                        aria-hidden="true"
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          isSelected
                            ? "border-[#4A2531]"
                            : "border-[#C8B8A6]"
                        }`}
                      >
                        {isSelected ? (
                          <span className="h-2 w-2 rounded-full bg-[#4A2531]" />
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Main Catalogue Grid */}
      <div className="mx-auto max-w-6xl px-5 py-9 sm:px-8 lg:px-10 lg:py-12">
        {!loaded ? (
          <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:gap-x-7 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-9 lg:gap-y-11">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="flex flex-col">
                <div className="aspect-[3/4] w-full animate-pulse bg-surface" />
                <div className="mt-3 h-3 w-20 animate-pulse bg-surface" />
                <div className="mt-2 h-5 w-3/4 animate-pulse bg-surface" />
                <div className="mt-2 h-4 w-16 animate-pulse bg-surface" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="border border-hairline bg-surface/50 px-6 py-16 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-burgundy">
              Connection Notice
            </p>
            <h2 className="mt-3 font-serif text-2xl font-normal text-foreground">
              Unable to Load the Collection
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-brown">
              {error}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoaded(false);
                setReloadTick((t) => t + 1);
              }}
              className="mt-8 rounded-md bg-burgundy px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-burgundy-deep"
            >
              Try Again
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="border border-hairline bg-surface/50 px-6 py-20 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-burgundy">
              No Results
            </p>
            <h2 className="mt-3 font-serif text-3xl font-normal text-foreground">
              {hasActiveRouteScope
                ? "No Pieces Match Your Selection"
                : "No Products Published Yet"}
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted-brown">
              {hasActiveRouteScope
                ? "Try browsing another department or view the full ATELIER catalogue."
                : "Active pieces from MongoDB will appear here as soon as they are published."}
            </p>
            {hasActiveRouteScope ? (
              <button
                type="button"
                onClick={handleResetView}
                className="mt-8 rounded-md border border-burgundy px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-burgundy transition-colors hover:bg-burgundy hover:text-white"
              >
                View Full Collection
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {/* First Product Grid Group */}
            <div
              className={`grid grid-cols-2 gap-x-5 gap-y-9 sm:gap-x-7 lg:gap-x-9 lg:gap-y-11 ${
                gridDensity === "editorial" ? "lg:grid-cols-2" : "md:grid-cols-3 lg:grid-cols-4"
              }`}
            >
              {firstSplit.map((product, index) => (
                <EditorialProductCard
                  key={product._id}
                  product={product}
                  isWishlisted={wishlistIds.has(product._id)}
                  onToggleWishlist={handleToggleWishlist}
                  isLcp={index === 0}
                  isAboveFold={index < 4}
                  index={index}
                />
              ))}
            </div>

            {/* Restrained Editorial Intermission Banner (authentic brand asset) */}
            {secondSplit.length > 0 ? (
              <section className="my-14 overflow-hidden border border-hairline bg-burgundy-deep text-[#FBF9F6] lg:my-16">
                <div className="grid grid-cols-1 items-center lg:grid-cols-12">
                  <div className="relative aspect-[16/10] w-full lg:col-span-6 lg:aspect-[16/11]">
                    <Image
                      src="/images/brand-story.jpg"
                      alt="ATELIER curated studio interior"
                      fill
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      className="object-cover"
                    />
                  </div>
                  <div className="p-8 sm:p-10 lg:col-span-6 lg:p-14">
                    <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-[#D8C4A8]">
                      ATELIER · Fashion &amp; Living
                    </p>
                    <h2 className="mt-3 font-serif text-3xl font-normal leading-tight text-[#FBF9F6] sm:text-4xl">
                      Curated Pieces for Wardrobe &amp; Home
                    </h2>
                    <p className="mt-4 max-w-md text-sm leading-7 text-[#FBF9F6]/80">
                      Discover garments, timepieces, footwear, bags, skincare,
                      and home objects unified by warm tones and restraint.
                    </p>
                    <Link
                      href="/#brand-story"
                      className="mt-7 inline-flex items-center rounded-md border border-[#D8C4A8] px-6 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-[#FBF9F6] transition-colors hover:bg-[#D8C4A8] hover:text-[#3D0014]"
                    >
                      Discover ATELIER
                    </Link>
                  </div>
                </div>
              </section>
            ) : null}

            {/* Remaining Products */}
            {secondSplit.length > 0 ? (
              <div
                className={`grid grid-cols-2 gap-x-5 gap-y-9 sm:gap-x-7 lg:gap-x-9 lg:gap-y-11 ${
                  gridDensity === "editorial" ? "lg:grid-cols-2" : "md:grid-cols-3 lg:grid-cols-4"
                }`}
              >
                {secondSplit.map((product, index) => (
                  <EditorialProductCard
                    key={product._id}
                    product={product}
                    isWishlisted={wishlistIds.has(product._id)}
                    onToggleWishlist={handleToggleWishlist}
                    index={index}
                  />
                ))}
              </div>
            ) : null}

            {/* Progress Indicator & Discover More */}
            <div className="mt-16 flex flex-col items-center border-t border-hairline pt-12 text-center">
              <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-brown">
                Showing {displayedProducts.length} of {filteredProducts.length}{" "}
                {filteredProducts.length === 1 ? "piece" : "pieces"}
              </p>
              <div className="mt-3 h-[2px] w-48 overflow-hidden bg-surface">
                <div
                  className="h-full bg-burgundy transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {displayedProducts.length < filteredProducts.length ? (
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) => prev + LOAD_MORE_STEP)
                  }
                  className="mt-7 rounded-md border border-burgundy bg-transparent px-8 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-burgundy transition-colors hover:bg-burgundy hover:text-white"
                >
                  Discover More
                </button>
              ) : null}
            </div>
          </>
        )}
      </div>

      {/* Minimal Service Information Strip (Real ATELIER Policies) */}
      <section className="border-t border-hairline bg-surface/60 px-4 py-12 sm:px-6 lg:px-10">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-hairline bg-background p-5">
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-burgundy">
              Complimentary Shipping
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-brown">
              Free standard insured delivery on orders above ₹5,000.
            </p>
          </div>
          <div className="border border-hairline bg-background p-5">
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-burgundy">
              Standard Shipping
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-brown">
              ₹250 flat shipping charge on orders below ₹5,000.
            </p>
          </div>
          <div className="border border-hairline bg-background p-5">
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-burgundy">
              Delivery Window
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-brown">
              Estimated standard delivery within 3–5 business days.
            </p>
          </div>
          <div className="border border-hairline bg-background p-5">
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-burgundy">
              Secure Payments
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-brown">
              Pay via Razorpay (UPI, Cards, Net Banking) or Cash on Delivery.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
