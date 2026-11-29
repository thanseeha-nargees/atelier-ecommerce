"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { type TouchEvent, useEffect, useRef, useState } from "react";
import { addToCart } from "@/lib/api/cart";
import {
  fetchProductBySlug,
  fetchProducts,
  ProductNotFoundError,
} from "@/lib/api/products";
import {
  addToWishlist,
  fetchWishlist,
  removeFromWishlist,
} from "@/lib/api/wishlist";
import { getCustomerSession } from "@/lib/auth/storage";
import { formatPrice, getDiscountPercentage } from "@/lib/format";
import type { Product, ProductCategory } from "@/types/product";

interface DetailState {
  key: string;
  product: Product | null;
  related: Product[];
  notFound: boolean;
  error: string | null;
}

type AccordionKey = "description" | "specifications" | "variants" | "delivery";

function getSizeFieldLabel(category: ProductCategory): string {
  if (category === "Footwear") return "Shoe Size";
  if (category === "Clothing") return "Size";
  return "Size / Option";
}

function formatSpecValue(value: string | number | boolean): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function extractProductType(product: Product): string | null {
  const specs = product.specifications;
  if (!specs) return null;
  for (const key of ["type", "Type", "productType", "Product Type", "style", "Style"]) {
    const value = specs[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim().toLowerCase();
    }
  }
  return null;
}

function rankRelatedProducts(current: Product, candidates: Product[]): Product[] {
  const currentBrand = current.brand?.trim().toLowerCase() || null;
  const currentColorNames = new Set(
    current.colors.map((c) => c.name.trim().toLowerCase()).filter(Boolean),
  );
  const currentColorHexes = new Set(
    current.colors.map((c) => c.hex.trim().toLowerCase()).filter(Boolean),
  );
  const currentType = extractProductType(current);

  return candidates
    .filter((item) => item._id !== current._id && item.isActive)
    .map((item, originalIndex) => {
      let score = 0;

      if (currentBrand && item.brand?.trim().toLowerCase() === currentBrand) {
        score += 3;
      }

      if (currentColorNames.size > 0 || currentColorHexes.size > 0) {
        const hasSharedColor = item.colors.some(
          (c) =>
            currentColorNames.has(c.name.trim().toLowerCase()) ||
            currentColorHexes.has(c.hex.trim().toLowerCase()),
        );
        if (hasSharedColor) {
          score += 2;
        }
      }

      if (currentType && extractProductType(item) === currentType) {
        score += 2;
      }

      return { item, score, originalIndex };
    })
    .sort((a, b) =>
      b.score !== a.score ? b.score - a.score : a.originalIndex - a.originalIndex,
    )
    .slice(0, 8)
    .map((entry) => entry.item);
}

function RelatedCarouselCard({
  product,
  isWishlisted,
  onToggleWishlist,
}: {
  product: Product;
  isWishlisted: boolean;
  onToggleWishlist: (product: Product) => Promise<void>;
}) {
  const router = useRouter();
  const [isAdding, setIsAdding] = useState(false);
  const [isTogglingWishlist, setIsTogglingWishlist] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const primaryImage = product.images[0];
  const discountPercent = getDiscountPercentage(
    product.price,
    product.discountPrice,
  );
  const hasDiscount =
    discountPercent !== null && product.discountPrice !== undefined;
  const detailHref = `/products/${encodeURIComponent(product.slug)}`;
  const isOutOfStock = product.stock <= 0;

  async function handleQuickAdd() {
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
      router.push(`/login?redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }

    setIsAdding(true);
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

  return (
    <article className="group flex w-[250px] shrink-0 snap-start flex-col rounded-2xl border border-[#E5DACB]/60 bg-background p-3 transition-colors hover:border-burgundy/40 sm:w-[272px]">
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-surface">
        <Link href={detailHref} className="relative block h-full w-full">
          {primaryImage?.secure_url ? (
            <Image
              src={primaryImage.secure_url}
              alt={primaryImage.alt || product.name}
              fill
              sizes="272px"
              className="object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : null}
        </Link>

        {hasDiscount ? (
          <span className="absolute left-3 top-3 bg-burgundy px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-white">
            -{discountPercent}%
          </span>
        ) : null}

        <button
          type="button"
          onClick={handleWishlistClick}
          disabled={isTogglingWishlist}
          aria-label={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-md border border-hairline/80 bg-background/95 text-burgundy transition-colors hover:bg-burgundy hover:text-white disabled:opacity-60 lg:bg-background/90 lg:backdrop-blur-sm"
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
        </button>
      </div>

      <Link href={detailHref} className="mt-3.5 flex flex-1 flex-col gap-1">
        <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-warm-taupe">
          {product.brand ? `${product.brand} · ${product.category}` : product.category}
        </p>
        <h3 className="line-clamp-2 font-serif text-lg font-normal leading-snug text-foreground transition-colors group-hover:text-burgundy">
          {product.name}
        </h3>
        <div className="mt-auto flex items-baseline gap-2 pt-1.5 text-sm">
          {hasDiscount ? (
            <>
              <span className="font-medium text-burgundy">
                {formatPrice(product.discountPrice!)}
              </span>
              <span className="text-xs text-warm-taupe line-through">
                {formatPrice(product.price)}
              </span>
            </>
          ) : (
            <span className="font-medium text-foreground">
              {formatPrice(product.price)}
            </span>
          )}
        </div>
      </Link>

      <button
        type="button"
        disabled={isOutOfStock || isAdding}
        onClick={handleQuickAdd}
        className="mt-3.5 w-full rounded-md border border-[#C8B8A6] bg-transparent px-4 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[#4A2531] transition-colors hover:border-burgundy hover:bg-burgundy hover:text-white disabled:cursor-not-allowed disabled:border-hairline disabled:text-warm-taupe"
      >
        {isOutOfStock ? "Out of Stock" : isAdding ? "Adding..." : feedback ?? "Quick Add"}
      </button>
    </article>
  );
}

export function ProductDetailClient() {
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const searchParams = useSearchParams();
  const params = useParams<{ slug: string }>();
  const rawSlug = params?.slug ?? "";
  const slug = decodeURIComponent(rawSlug);

  const pendingAction = searchParams.get("pendingAction");
  const pendingColor = searchParams.get("color");
  const pendingSize = searchParams.get("size");
  const pendingQty = Number(searchParams.get("qty") ?? "1");

  const [reloadTick, setReloadTick] = useState(0);
  const requestKey = `${slug}|${reloadTick}`;

  const [state, setState] = useState<DetailState>({
    key: "",
    product: null,
    related: [],
    notFound: false,
    error: null,
  });

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedColor, setSelectedColor] = useState<string | null>(pendingColor);
  const [selectedSize, setSelectedSize] = useState<string | null>(pendingSize);
  const [quantity, setQuantity] = useState(
    Number.isInteger(pendingQty) && pendingQty >= 1 ? pendingQty : 1,
  );
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [isSavingWishlist, setIsSavingWishlist] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [openAccordions, setOpenAccordions] = useState<Record<AccordionKey, boolean>>({
    description: true,
    specifications: false,
    variants: false,
    delivery: false,
  });
  const [actionNotice, setActionNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
    href?: string;
    linkLabel?: string;
  } | null>(null);

  const resumedActionRef = useRef<string | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const loading = state.key !== requestKey;

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();

    fetchProductBySlug(slug, controller.signal)
      .then(async (product) => {
        let related: Product[] = [];
        try {
          const relatedRes = await fetchProducts(
            { category: product.category, sort: "newest", limit: 20 },
            controller.signal,
          );
          related = rankRelatedProducts(product, relatedRes.data);
        } catch {
          related = [];
        }

        if (!controller.signal.aborted) {
          setState({
            key: requestKey,
            product,
            related,
            notFound: false,
            error: null,
          });
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState({
          key: requestKey,
          product: null,
          related: [],
          notFound: err instanceof ProductNotFoundError,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load product details.",
        });
      });

    return () => controller.abort();
  }, [requestKey, slug]);

  useEffect(() => {
    const session = getCustomerSession();
    if (!session) return;

    const controller = new AbortController();
    fetchWishlist(session.token, controller.signal)
      .then((data) => {
        setWishlistIds(new Set(data.products.map((item) => item._id)));
      })
      .catch(() => {
        // Non-critical pre-fetch
      });

    return () => controller.abort();
  }, []);

  // Resume pending Cart or Wishlist action after returning from /login
  useEffect(() => {
    const product = state.product;
    if (!product || !pendingAction) return;

    const resumeKey = `${product._id}:${pendingAction}`;
    if (resumedActionRef.current === resumeKey) return;

    const session = getCustomerSession();
    if (!session) return;

    resumedActionRef.current = resumeKey;
    const cleanUrl = `/products/${encodeURIComponent(product.slug)}`;

    if (pendingAction === "cart" || pendingAction === "buy_now") {
      const resolvedColor =
        pendingColor && product.colors.some((c) => c.name === pendingColor)
          ? pendingColor
          : product.colors[0]?.name;
      const resolvedSize =
        pendingSize && product.sizes.includes(pendingSize)
          ? pendingSize
          : product.sizes[0];
      const safeQty =
        Number.isInteger(pendingQty) && pendingQty >= 1
          ? Math.min(pendingQty, Math.max(1, product.stock))
          : 1;

      addToCart(session.token, {
        productId: product._id,
        quantity: safeQty,
        color: resolvedColor,
        size: resolvedSize,
      })
        .then(() => {
          if (pendingAction === "buy_now") {
            router.replace("/checkout");
            return;
          }
          setActionNotice({
            type: "success",
            text: `"${product.name}" has been added to your shopping bag.`,
            href: "/cart",
            linkLabel: "View Bag",
          });
          router.replace(cleanUrl, { scroll: false });
        })
        .catch((err: unknown) => {
          setActionNotice({
            type: "error",
            text:
              err instanceof Error
                ? err.message
                : "Unable to add this piece to your bag.",
          });
          router.replace(cleanUrl, { scroll: false });
        });
    } else if (pendingAction === "wishlist") {
      addToWishlist(session.token, product._id)
        .then((updated) => {
          setWishlistIds(new Set(updated.products.map((item) => item._id)));
          setActionNotice({
            type: "success",
            text: `"${product.name}" has been saved to your wishlist.`,
            href: "/wishlist",
            linkLabel: "View Wishlist",
          });
        })
        .catch((err: unknown) => {
          setActionNotice({
            type: "error",
            text:
              err instanceof Error
                ? err.message
                : "Unable to save this piece to your wishlist.",
          });
        })
        .finally(() => {
          router.replace(cleanUrl, { scroll: false });
        });
    }
  }, [
    state.product,
    pendingAction,
    pendingColor,
    pendingSize,
    pendingQty,
    router,
  ]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-10 lg:py-12">
        <div className="h-4 w-48 animate-pulse bg-surface" />
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <div className="mx-auto aspect-[4/5] w-full max-w-[480px] animate-pulse bg-surface lg:mx-0 lg:max-w-[490px]" />
          </div>
          <div className="space-y-5 lg:col-span-6 lg:max-w-[460px]">
            <div className="h-4 w-28 animate-pulse bg-surface" />
            <div className="h-10 w-3/4 animate-pulse bg-surface" />
            <div className="h-6 w-32 animate-pulse bg-surface" />
            <div className="h-28 w-full animate-pulse bg-surface" />
            <div className="h-12 w-full animate-pulse bg-surface" />
          </div>
        </div>
      </div>
    );
  }

  if (state.notFound) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-24 text-center lg:px-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-burgundy">
          404 · Not Found
        </p>
        <h1 className="mt-4 font-serif text-4xl font-normal text-foreground">
          Piece Not Found
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted-brown">
          The product you are looking for may have been archived or is no longer
          available.
        </p>
        <Link
          href="/products"
          className="mt-8 inline-block rounded-md bg-burgundy px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-burgundy-deep"
        >
          Explore Collection
        </Link>
      </div>
    );
  }

  if (state.error || !state.product) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-24 text-center lg:px-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-burgundy">
          Connection Notice
        </p>
        <h1 className="mt-4 font-serif text-3xl font-normal text-foreground">
          Unable to Load Product
        </h1>
        <p className="mt-3 text-sm text-muted-brown">
          {state.error ?? "Something went wrong while fetching this piece."}
        </p>
        <div className="mt-8 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="rounded-md bg-burgundy px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-burgundy-deep"
          >
            Try Again
          </button>
          <Link
            href="/products"
            className="rounded-md border border-hairline px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-foreground hover:border-burgundy"
          >
            Back to Collection
          </Link>
        </div>
      </div>
    );
  }

  const product = state.product;
  const activeColor =
    selectedColor && product.colors.some((c) => c.name === selectedColor)
      ? selectedColor
      : product.colors[0]?.name ?? null;

  const colorMatchedImages = activeColor
    ? product.images.filter(
        (img) => img.color?.trim().toLowerCase() === activeColor.toLowerCase(),
      )
    : [];

  const images =
    colorMatchedImages.length > 0 ? colorMatchedImages : product.images;
  const safeImageIndex =
    selectedImageIndex >= 0 && selectedImageIndex < images.length
      ? selectedImageIndex
      : 0;
  const activeImage = images[safeImageIndex];

  const activeSize =
    selectedSize && product.sizes.includes(selectedSize)
      ? selectedSize
      : product.sizes[0] ?? null;

  const discountPercent = getDiscountPercentage(
    product.price,
    product.discountPrice,
  );
  const hasDiscount =
    discountPercent !== null && product.discountPrice !== undefined;

  const specEntries = Object.entries(product.specifications ?? {}).filter(
    ([key, value]) => key.trim() !== "" && value !== "",
  );

  const hasSizeChart = Boolean(
    product.sizeChart &&
      product.sizeChart.headers?.length > 0 &&
      product.sizeChart.rows?.length > 0,
  );

  const isOutOfStock = product.stock <= 0;
  const clampedQuantity = isOutOfStock
    ? 1
    : Math.min(Math.max(1, quantity), product.stock);
  const isCurrentWishlisted = wishlistIds.has(product._id);

  function toggleAccordion(key: AccordionKey) {
    setOpenAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function redirectToLoginWithIntent(action: "cart" | "wishlist" | "buy_now") {
    const query = new URLSearchParams({
      pendingAction: action,
      productId: product._id,
    });
    if (activeColor) query.set("color", activeColor);
    if (activeSize) query.set("size", activeSize);
    if (action === "cart" || action === "buy_now") {
      query.set("qty", String(clampedQuantity));
    }

    const returnUrl = `/products/${encodeURIComponent(product.slug)}?${query.toString()}`;
    router.push(`/login?redirect=${encodeURIComponent(returnUrl)}`);
  }

  async function handleCartOrBuyNow(mode: "cart" | "buy_now") {
    if (isOutOfStock) {
      setActionNotice({
        type: "error",
        text: "This piece is currently out of stock.",
      });
      return;
    }

    if (product.colors.length > 0 && !activeColor) {
      setActionNotice({
        type: "error",
        text: "Please select a colour option before adding to your bag.",
      });
      return;
    }

    if (product.sizes.length > 0 && !activeSize) {
      setActionNotice({
        type: "error",
        text: "Please select a size option before adding to your bag.",
      });
      return;
    }

    const session = getCustomerSession();
    if (!session) {
      redirectToLoginWithIntent(mode);
      return;
    }

    setIsAddingToCart(true);
    setActionNotice(null);

    try {
      await addToCart(session.token, {
        productId: product._id,
        quantity: clampedQuantity,
        color: activeColor ?? undefined,
        size: activeSize ?? undefined,
      });
      if (mode === "buy_now") {
        router.push("/checkout");
        return;
      }
      setActionNotice({
        type: "success",
        text: `"${product.name}" has been added to your shopping bag.`,
        href: "/cart",
        linkLabel: "View Bag",
      });
    } catch (err: unknown) {
      setActionNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to add this piece to your bag.",
      });
    } finally {
      setIsAddingToCart(false);
    }
  }

  async function handleToggleWishlist(target: Product) {
    const session = getCustomerSession();
    if (!session) {
      const returnUrl = `/products/${encodeURIComponent(target.slug)}?pendingAction=wishlist&productId=${encodeURIComponent(target._id)}`;
      router.push(`/login?redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }

    const currentlySaved = wishlistIds.has(target._id);
    if (target._id === product._id) {
      setIsSavingWishlist(true);
      setActionNotice(null);
    }

    try {
      const updated = currentlySaved
        ? await removeFromWishlist(session.token, target._id)
        : await addToWishlist(session.token, target._id);

      setWishlistIds(new Set(updated.products.map((item) => item._id)));

      if (target._id === product._id) {
        setActionNotice({
          type: "success",
          text: currentlySaved
            ? `"${product.name}" was removed from your wishlist.`
            : `"${product.name}" has been saved to your wishlist.`,
          href: "/wishlist",
          linkLabel: "View Wishlist",
        });
      }
    } catch (err: unknown) {
      if (target._id === product._id) {
        setActionNotice({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "Unable to update your wishlist.",
        });
      }
    } finally {
      if (target._id === product._id) {
        setIsSavingWishlist(false);
      }
    }
  }

  async function handleShare() {
    if (typeof window === "undefined") return;
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${product.name} — ATELIER`,
          url: shareUrl,
        });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setShareFeedback("Link copied");
        setTimeout(() => setShareFeedback(null), 2200);
      }
    } catch {
      // Ignore cancelled native share dialog
    }
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (touchStartXRef.current === null || images.length <= 1) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;

    if (Math.abs(delta) < 40) return;
    if (delta < 0) {
      setSelectedImageIndex((prev) => (prev + 1) % images.length);
    } else {
      setSelectedImageIndex((prev) => (prev - 1 + images.length) % images.length);
    }
  }

  function scrollCarousel(direction: "prev" | "next") {
    if (!carouselRef.current) return;
    const offset = direction === "next" ? 320 : -320;
    carouselRef.current.scrollBy({ left: offset, behavior: "smooth" });
  }

  const effectivePrice = hasDiscount ? product.discountPrice! : product.price;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-20 lg:pt-10">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-warm-taupe lg:mb-7"
      >
        <Link href="/products" className="transition-colors hover:text-burgundy">
          Collection
        </Link>
        <span>/</span>
        <Link
          href={`/products?category=${encodeURIComponent(product.category)}`}
          className="transition-colors hover:text-burgundy"
        >
          {product.category}
        </Link>
        <span>/</span>
        <span className="truncate text-foreground">{product.name}</span>
      </nav>

      {/* Main Editorial Product Grid */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Left: Swipeable Editorial Gallery */}
        <div className="lg:col-span-6">
          <div className="mx-auto w-full max-w-[480px] lg:mx-0 lg:max-w-[490px]">
          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="group relative aspect-[4/5] w-full overflow-hidden border border-hairline/70 bg-surface select-none"
          >
            {activeImage?.secure_url ? (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeImage.public_id || safeImageIndex}
                  initial={
                    prefersReducedMotion ? false : { opacity: 0, scale: 0.988 }
                  }
                  animate={{ opacity: 1, scale: 1 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="relative h-full w-full"
                >
                  <Image
                    src={activeImage.secure_url}
                    alt={activeImage.alt || product.name}
                    fill
                    preload
                    sizes="(max-width: 767px) 100vw, 500px"
                    className="object-cover transition-transform duration-700 ease-out"
                  />
                </motion.div>
              </AnimatePresence>
            ) : null}

            {hasDiscount ? (
              <span className="absolute left-4 top-4 bg-burgundy px-3 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-white">
                -{discountPercent}%
              </span>
            ) : null}

            {/* Top-right Gallery Actions: Wishlist + Share */}
            <div className="absolute right-4 top-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleWishlist(product)}
                disabled={isSavingWishlist}
                aria-label={isCurrentWishlisted ? "Remove from wishlist" : "Save to wishlist"}
                title={isCurrentWishlisted ? "Remove from wishlist" : "Save to wishlist"}
                className="flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-background/95 text-burgundy transition-colors hover:bg-burgundy hover:text-white disabled:opacity-60 lg:bg-background/90 lg:backdrop-blur-sm"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill={isCurrentWishlisted ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 20.5s-7.5-4.7-9.5-9A5.4 5.4 0 0 1 12 6.4a5.4 5.4 0 0 1 9.5 5.1c-2 4.3-9.5 9-9.5 9Z"
                  />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                aria-label="Share product link"
                title="Share product link"
                className="flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-background/95 text-burgundy transition-colors hover:bg-burgundy hover:text-white lg:bg-background/90 lg:backdrop-blur-sm"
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
                    d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0-12.814a2.25 2.25 0 1 0 3.935-2.186 2.25 2.25 0 0 0-3.935 2.186Zm0 12.814a2.25 2.25 0 1 0 3.933 2.185 2.25 2.25 0 0 0-3.933-2.185Z"
                  />
                </svg>
              </button>
            </div>

            {shareFeedback ? (
              <span className="absolute right-4 top-15 bg-burgundy-deep px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-white">
                {shareFeedback}
              </span>
            ) : null}

            {/* Prev / Next Image Controls */}
            {images.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedImageIndex(
                      (prev) => (prev - 1 + images.length) % images.length,
                    )
                  }
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md border border-hairline bg-background/85 text-burgundy opacity-90 transition-opacity hover:bg-burgundy hover:text-white lg:opacity-0 lg:group-hover:opacity-100"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedImageIndex((prev) => (prev + 1) % images.length)
                  }
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md border border-hairline bg-background/85 text-burgundy opacity-90 transition-opacity hover:bg-burgundy hover:text-white lg:opacity-0 lg:group-hover:opacity-100"
                >
                  →
                </button>

                {/* Mobile / Gallery Indicators */}
                <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5">
                  {images.map((_, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setSelectedImageIndex(index)}
                      aria-label={`View image ${index + 1}`}
                      className={`h-1.5 transition-[width,background-color] duration-200 ${
                        index === safeImageIndex
                          ? "w-6 bg-burgundy"
                          : "w-1.5 bg-background/80"
                      }`}
                    />
                  ))}
                </div>
              </>
            ) : null}
          </div>

          {/* Thumbnails */}
          {images.length > 1 ? (
            <div className="mt-3.5 grid grid-cols-4 gap-2.5 sm:grid-cols-6 sm:gap-3">
              {images.map((image, index) => (
                <button
                  key={`${image.public_id}-${index}`}
                  type="button"
                  onClick={() => setSelectedImageIndex(index)}
                  aria-label={`Select image ${index + 1}`}
                  className={`relative aspect-[4/5] overflow-hidden rounded-md border bg-surface transition-[border-color,opacity] duration-200 ${
                    index === safeImageIndex
                      ? "border-burgundy ring-1 ring-burgundy"
                      : "border-hairline opacity-75 hover:opacity-100"
                  }`}
                >
                  <Image
                    src={image.secure_url}
                    alt={image.alt || `${product.name} thumbnail ${index + 1}`}
                    fill
                    sizes="100px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          ) : null}
          </div>
        </div>

        {/* Right: Product Information & Purchase Controls */}
        <div className="lg:col-span-6">
          <div className="lg:sticky lg:top-28 lg:max-w-[460px]">
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-burgundy">
              {product.brand
                ? `${product.brand} · ${product.category}`
                : product.category}
            </p>

            <h1 className="mt-3 font-serif text-3xl font-normal leading-tight tracking-tight text-foreground sm:text-4xl">
              {product.name}
            </h1>

            {/* Price & Stock */}
            <div className="mt-5 flex flex-wrap items-baseline justify-between gap-4 border-b border-hairline pb-6">
              <div className="flex items-baseline gap-3">
                {hasDiscount ? (
                  <>
                    <span className="font-serif text-2xl text-burgundy">
                      {formatPrice(product.discountPrice!)}
                    </span>
                    <span className="text-sm text-warm-taupe line-through">
                      {formatPrice(product.price)}
                    </span>
                    <span className="bg-surface px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-burgundy">
                      Save {discountPercent}%
                    </span>
                  </>
                ) : (
                  <span className="font-serif text-2xl text-foreground">
                    {formatPrice(product.price)}
                  </span>
                )}
              </div>

              <span
                className={`text-[10px] font-medium uppercase tracking-[0.2em] ${
                  isOutOfStock ? "text-muted-brown" : "text-burgundy"
                }`}
              >
                {isOutOfStock
                  ? "Out of Stock"
                  : product.stock <= 5
                    ? `Low Stock · ${product.stock} left`
                    : "In Stock"}
              </span>
            </div>

            {/* Colour Selector */}
            {product.colors.length > 0 ? (
              <div className="mt-6">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-muted-brown">
                    Colour
                  </span>
                  <span className="text-xs text-foreground">{activeColor}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-3">
                  {product.colors.map((color) => {
                    const isSelected = color.name === activeColor;
                    return (
                      <button
                        key={color.name}
                        type="button"
                        onClick={() => {
                          setSelectedColor(color.name);
                          setSelectedImageIndex(0);
                        }}
                        aria-label={`Select colour ${color.name}`}
                        title={color.name}
                        className={`flex items-center gap-2 border px-3 py-1.5 text-xs transition-colors ${
                          isSelected
                            ? "border-burgundy bg-surface text-burgundy"
                            : "border-hairline bg-background text-foreground hover:border-burgundy/60"
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-foreground/20"
                          style={{ backgroundColor: color.hex }}
                        />
                        <span>{color.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Size Selector */}
            {product.sizes.length > 0 ? (
              <div className="mt-6">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-muted-brown">
                    {getSizeFieldLabel(product.category)}
                  </span>
                  <span className="text-xs text-foreground">{activeSize}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  {product.sizes.map((size) => {
                    const isSelected = size === activeSize;
                    return (
                      <button
                        key={size}
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => setSelectedSize(size)}
                        className={`min-w-[46px] rounded-md border px-3.5 py-2 text-xs font-medium uppercase tracking-[0.14em] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                          isSelected
                            ? "border-burgundy bg-burgundy text-white"
                            : "border-hairline bg-background text-foreground hover:border-burgundy"
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Quantity */}
            {!isOutOfStock ? (
              <div className="mt-6 flex items-center justify-between border-y border-hairline py-4">
                <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-muted-brown">
                  Quantity
                </span>
                <div className="flex items-center overflow-hidden rounded-md border border-hairline bg-background">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() =>
                      setQuantity((q) => Math.max(1, q - 1))
                    }
                    className="px-3.5 py-1.5 text-sm text-foreground transition-colors hover:bg-surface"
                  >
                    −
                  </button>
                  <span className="min-w-[36px] text-center text-xs font-medium tabular-nums text-foreground">
                    {clampedQuantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() =>
                      setQuantity((q) => Math.min(product.stock, q + 1))
                    }
                    className="px-3.5 py-1.5 text-sm text-foreground transition-colors hover:bg-surface"
                  >
                    +
                  </button>
                </div>
              </div>
            ) : null}

            {/* Action Feedback */}
            {actionNotice ? (
              <div
                role="status"
                className={`mt-5 border px-4 py-3 text-xs leading-relaxed ${
                  actionNotice.type === "error"
                    ? "border-burgundy bg-surface text-burgundy-deep"
                    : "border-hairline bg-surface/60 text-foreground"
                }`}
              >
                <span>{actionNotice.text} </span>
                {actionNotice.href && actionNotice.linkLabel ? (
                  <Link
                    href={actionNotice.href}
                    className="font-medium uppercase tracking-[0.16em] text-burgundy underline underline-offset-4"
                  >
                    {actionNotice.linkLabel}
                  </Link>
                ) : null}
              </div>
            ) : null}

            {/* Desktop Purchase Actions */}
            <div className="mt-6 space-y-3">
              <button
                type="button"
                disabled={isOutOfStock || isAddingToCart}
                onClick={() => void handleCartOrBuyNow("cart")}
                className="w-full rounded-md bg-burgundy px-6 py-4 text-[11px] font-medium uppercase tracking-[0.24em] text-white transition-colors hover:bg-burgundy-deep disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isOutOfStock
                  ? "Out of Stock"
                  : isAddingToCart
                    ? "Adding to Bag..."
                    : "Add to Bag"}
              </button>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={isOutOfStock || isAddingToCart}
                  onClick={() => void handleCartOrBuyNow("buy_now")}
                  className="rounded-md border border-burgundy bg-transparent px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-burgundy transition-colors hover:bg-burgundy hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Buy Now
                </button>

                <button
                  type="button"
                  disabled={isSavingWishlist}
                  onClick={() => void handleToggleWishlist(product)}
                  className="rounded-md border border-hairline bg-surface/50 px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-foreground transition-colors hover:border-burgundy hover:text-burgundy disabled:opacity-50"
                >
                  {isCurrentWishlisted ? "Saved in Wishlist" : "Save to Wishlist"}
                </button>
              </div>
            </div>

            {/* Product Information Accordions */}
            <div className="mt-8 divide-y divide-hairline border-y border-hairline">
              {/* Description */}
              <div>
                <button
                  type="button"
                  aria-expanded={openAccordions.description}
                  onClick={() => toggleAccordion("description")}
                  className="flex w-full items-center justify-between py-4 text-left"
                >
                  <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-foreground">
                    Product Description
                  </span>
                  <span className="text-sm text-burgundy">
                    {openAccordions.description ? "−" : "+"}
                  </span>
                </button>
                {openAccordions.description ? (
                  <div className="pb-5 text-sm leading-7 text-muted-brown whitespace-pre-line">
                    {product.description}
                  </div>
                ) : null}
              </div>

              {/* Specifications & Size Chart */}
              {specEntries.length > 0 || hasSizeChart ? (
                <div>
                  <button
                    type="button"
                    aria-expanded={openAccordions.specifications}
                    onClick={() => toggleAccordion("specifications")}
                    className="flex w-full items-center justify-between py-4 text-left"
                  >
                    <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-foreground">
                      Specifications
                    </span>
                    <span className="text-sm text-burgundy">
                      {openAccordions.specifications ? "−" : "+"}
                    </span>
                  </button>
                  {openAccordions.specifications ? (
                    <div className="space-y-5 pb-5">
                      {specEntries.length > 0 ? (
                        <dl className="divide-y divide-hairline/70 border border-hairline bg-surface/30">
                          {specEntries.map(([key, value]) => (
                            <div
                              key={key}
                              className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs"
                            >
                              <dt className="uppercase tracking-[0.14em] text-muted-brown">
                                {key}
                              </dt>
                              <dd className="text-right font-medium text-foreground">
                                {formatSpecValue(value)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : null}

                      {hasSizeChart && product.sizeChart ? (
                        <div>
                          <div className="mb-2 flex items-baseline justify-between">
                            <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-burgundy">
                              Size Guide
                            </span>
                            {product.sizeChart.unit ? (
                              <span className="text-[10px] uppercase tracking-[0.16em] text-muted-brown">
                                Unit: {product.sizeChart.unit}
                              </span>
                            ) : null}
                          </div>
                          <div className="overflow-x-auto border border-hairline">
                            <table className="w-full border-collapse text-left text-xs">
                              <thead>
                                <tr className="border-b border-hairline bg-surface text-[10px] uppercase tracking-[0.16em] text-muted-brown">
                                  {product.sizeChart.headers.map((header) => (
                                    <th key={header} className="px-3 py-2 font-medium">
                                      {header}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-hairline">
                                {product.sizeChart.rows.map((row, idx) => (
                                  <tr key={idx}>
                                    {product.sizeChart!.headers.map((header) => (
                                      <td key={header} className="px-3 py-2 text-foreground">
                                        {row[header] ?? "—"}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Available Variants */}
              {product.colors.length > 0 || product.sizes.length > 0 ? (
                <div>
                  <button
                    type="button"
                    aria-expanded={openAccordions.variants}
                    onClick={() => toggleAccordion("variants")}
                    className="flex w-full items-center justify-between py-4 text-left"
                  >
                    <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-foreground">
                      Available Variants
                    </span>
                    <span className="text-sm text-burgundy">
                      {openAccordions.variants ? "−" : "+"}
                    </span>
                  </button>
                  {openAccordions.variants ? (
                    <div className="space-y-2 pb-5 text-xs leading-6 text-muted-brown">
                      {product.colors.length > 0 ? (
                        <p>
                          <strong className="font-medium text-foreground">
                            Colours:{" "}
                          </strong>
                          {product.colors.map((c) => c.name).join(", ")}
                        </p>
                      ) : null}
                      {product.sizes.length > 0 ? (
                        <p>
                          <strong className="font-medium text-foreground">
                            Sizes:{" "}
                          </strong>
                          {product.sizes.join(", ")}
                        </p>
                      ) : null}
                      <p>
                        <strong className="font-medium text-foreground">
                          Availability:{" "}
                        </strong>
                        {isOutOfStock
                          ? "Currently out of stock"
                          : `${product.stock} unit${product.stock === 1 ? "" : "s"} in stock`}
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Delivery Information */}
              <div>
                <button
                  type="button"
                  aria-expanded={openAccordions.delivery}
                  onClick={() => toggleAccordion("delivery")}
                  className="flex w-full items-center justify-between py-4 text-left"
                >
                  <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-foreground">
                    Delivery Information
                  </span>
                  <span className="text-sm text-burgundy">
                    {openAccordions.delivery ? "−" : "+"}
                  </span>
                </button>
                {openAccordions.delivery ? (
                  <ul className="space-y-1.5 pb-5 text-xs leading-6 text-muted-brown">
                    <li>• Complimentary insured delivery on orders above ₹5,000.</li>
                    <li>• ₹250 flat shipping charge on orders below ₹5,000.</li>
                    <li>• Estimated standard delivery: 3–5 business days.</li>
                    <li>• Available via Razorpay (UPI, Cards, Net Banking) and Cash on Delivery.</li>
                  </ul>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Related Products Horizontal Carousel */}
      {state.related.length > 0 ? (
        <section className="mt-20 border-t border-hairline pt-14">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-burgundy">
                From the Same Department
              </p>
              <h2 className="mt-2 font-serif text-3xl font-normal text-foreground">
                More in {product.category}
              </h2>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden items-center gap-2 lg:flex">
                <button
                  type="button"
                  onClick={() => scrollCarousel("prev")}
                  aria-label="Scroll related products left"
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-background text-burgundy transition-colors hover:border-burgundy hover:bg-burgundy hover:text-white"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => scrollCarousel("next")}
                  aria-label="Scroll related products right"
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-background text-burgundy transition-colors hover:border-burgundy hover:bg-burgundy hover:text-white"
                >
                  →
                </button>
              </div>
              <Link
                href={`/products?category=${encodeURIComponent(product.category)}`}
                className="text-[11px] font-medium uppercase tracking-[0.2em] text-burgundy underline decoration-hairline underline-offset-8 hover:text-burgundy-deep"
              >
                View All {product.category}
              </Link>
            </div>
          </div>

          <div
            ref={carouselRef}
            className="mt-8 flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4"
          >
            {state.related.map((item) => (
              <RelatedCarouselCard
                key={item._id}
                product={item}
                isWishlisted={wishlistIds.has(item._id)}
                onToggleWishlist={handleToggleWishlist}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Mobile Sticky Purchase Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-background/95 px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-sm text-foreground">
              {product.name}
            </p>
            <p className="text-xs font-medium text-burgundy">
              {formatPrice(effectivePrice)}
            </p>
          </div>

          <button
            type="button"
            disabled={isSavingWishlist}
            onClick={() => void handleToggleWishlist(product)}
            aria-label={isCurrentWishlisted ? "Remove from wishlist" : "Save to wishlist"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface/50 text-burgundy transition-colors hover:border-burgundy disabled:opacity-50"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill={isCurrentWishlisted ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 20.5s-7.5-4.7-9.5-9A5.4 5.4 0 0 1 12 6.4a5.4 5.4 0 0 1 9.5 5.1c-2 4.3-9.5 9-9.5 9Z"
              />
            </svg>
          </button>

          <button
            type="button"
            disabled={isOutOfStock || isAddingToCart}
            onClick={() => void handleCartOrBuyNow("cart")}
            className="shrink-0 rounded-md bg-burgundy px-5 py-3 text-[10px] font-medium uppercase tracking-[0.2em] text-white transition-colors hover:bg-burgundy-deep disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isOutOfStock
              ? "Out of Stock"
              : isAddingToCart
                ? "Adding..."
                : "Add to Bag"}
          </button>
        </div>
      </div>
    </div>
  );
}
