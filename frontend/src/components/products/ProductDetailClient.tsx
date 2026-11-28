"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { addToCart } from "@/lib/api/cart";
import {
  fetchProductBySlug,
  fetchProducts,
  ProductNotFoundError,
} from "@/lib/api/products";
import { addToWishlist } from "@/lib/api/wishlist";
import { getCustomerSession } from "@/lib/auth/storage";
import { formatPrice, getDiscountPercentage } from "@/lib/format";
import type { Product, ProductCategory } from "@/types/product";
import { ProductCard } from "./ProductCard";

interface DetailState {
  key: string;
  product: Product | null;
  related: Product[];
  notFound: boolean;
  error: string | null;
}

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
    .filter((item) => item._id !== current._id)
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
      b.score !== a.score ? b.score - a.score : a.originalIndex - b.originalIndex,
    )
    .slice(0, 4)
    .map((entry) => entry.item);
}

export function ProductDetailClient() {
  const router = useRouter();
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
  const [selectedColor, setSelectedColor] = useState<string | null>(
    pendingColor,
  );
  const [selectedSize, setSelectedSize] = useState<string | null>(pendingSize);
  const [quantity, setQuantity] = useState(
    Number.isInteger(pendingQty) && pendingQty >= 1 ? pendingQty : 1,
  );
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [isSavingWishlist, setIsSavingWishlist] = useState(false);
  const [actionNotice, setActionNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
    href?: string;
    linkLabel?: string;
  } | null>(null);

  const resumedActionRef = useRef<string | null>(null);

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
        .then(() => {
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
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10 lg:py-16">
        <div className="h-4 w-48 animate-pulse bg-surface" />
        <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="aspect-[4/5] w-full animate-pulse bg-surface" />
          </div>
          <div className="space-y-5 lg:col-span-5">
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
        <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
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
          className="mt-8 inline-block bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
        >
          Explore Collection
        </Link>
      </div>
    );
  }

  if (state.error || !state.product) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-24 text-center lg:px-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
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
            className="bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
          >
            Try Again
          </button>
          <Link
            href="/products"
            className="border border-hairline px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-foreground hover:border-foreground"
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

  async function handleAddToWishlist() {
    const session = getCustomerSession();
    if (!session) {
      redirectToLoginWithIntent("wishlist");
      return;
    }

    setIsSavingWishlist(true);
    setActionNotice(null);

    try {
      await addToWishlist(session.token, product._id);
      setActionNotice({
        type: "success",
        text: `"${product.name}" has been saved to your wishlist.`,
        href: "/wishlist",
        linkLabel: "View Wishlist",
      });
    } catch (err: unknown) {
      setActionNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to save this piece to your wishlist.",
      });
    } finally {
      setIsSavingWishlist(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 lg:px-10 lg:py-16">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-warm-taupe">
        <Link href="/products" className="transition-colors hover:text-foreground">
          Collection
        </Link>
        <span>/</span>
        <Link
          href={`/products?category=${encodeURIComponent(product.category)}`}
          className="transition-colors hover:text-foreground"
        >
          {product.category}
        </Link>
        <span>/</span>
        <span className="text-foreground">{product.name}</span>
      </nav>

      {/* Main Product Grid */}
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
        {/* Image Gallery */}
        <div className="lg:col-span-7">
          <div className="relative aspect-[4/5] w-full overflow-hidden bg-surface">
            {activeImage?.secure_url ? (
              <Image
                src={activeImage.secure_url}
                alt={activeImage.alt || product.name}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 58vw"
                className="object-cover"
              />
            ) : null}

            {hasDiscount ? (
              <span className="absolute left-4 top-4 bg-foreground px-3 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-background">
                -{discountPercent}%
              </span>
            ) : null}
          </div>

          {images.length > 1 ? (
            <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-6">
              {images.map((image, index) => {
                const isSelected = index === safeImageIndex;
                return (
                  <button
                    key={image.public_id}
                    type="button"
                    onClick={() => setSelectedImageIndex(index)}
                    aria-label={`View image ${index + 1}`}
                    aria-current={isSelected ? "true" : undefined}
                    className={`relative aspect-[4/5] w-full overflow-hidden bg-surface transition-opacity ${
                      isSelected
                        ? "ring-1 ring-foreground ring-offset-2 ring-offset-background"
                        : "opacity-70 hover:opacity-100"
                    }`}
                  >
                    <Image
                      src={image.secure_url}
                      alt={image.alt || `${product.name} view ${index + 1}`}
                      fill
                      sizes="120px"
                      className="object-cover"
                    />
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Product Details & Controls */}
        <div className="lg:col-span-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
            {product.brand
              ? `${product.brand} · ${product.category}`
              : product.category}
          </p>

          <h1 className="mt-3 font-serif text-3xl font-normal leading-tight tracking-tight text-foreground sm:text-4xl">
            {product.name}
          </h1>

          {/* Pricing */}
          <div className="mt-5 flex items-baseline gap-3">
            {hasDiscount ? (
              <>
                <span className="text-xl font-medium text-foreground">
                  {formatPrice(product.discountPrice!)}
                </span>
                <span className="text-base text-warm-taupe line-through">
                  {formatPrice(product.price)}
                </span>
              </>
            ) : (
              <span className="text-xl font-medium text-foreground">
                {formatPrice(product.price)}
              </span>
            )}
          </div>

          <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
            {isOutOfStock
              ? "Currently Out of Stock"
              : `${product.stock} in stock`}
          </p>

          {/* Description */}
          <p className="mt-6 border-t border-hairline pt-6 text-sm leading-7 text-muted-brown">
            {product.description}
          </p>

          {/* Colours (only if available) */}
          {product.colors.length > 0 ? (
            <div className="mt-7">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.18em]">
                <span className="font-medium text-muted-brown">Colour</span>
                <span className="text-foreground">{activeColor}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-3">
                {product.colors.map((color) => {
                  const selected = color.name === activeColor;
                  return (
                    <button
                      key={`${color.name}-${color.hex}`}
                      type="button"
                      onClick={() => {
                        setSelectedColor(color.name);
                        setSelectedImageIndex(0);
                      }}
                      aria-label={`Select colour ${color.name}`}
                      aria-pressed={selected}
                      className={`flex items-center gap-2 border px-3 py-2 text-xs transition-colors ${
                        selected
                          ? "border-foreground bg-surface text-foreground"
                          : "border-hairline text-muted-brown hover:border-foreground"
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

          {/* Sizes (only if available) */}
          {product.sizes.length > 0 ? (
            <div className="mt-7">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.18em]">
                <span className="font-medium text-muted-brown">
                  {getSizeFieldLabel(product.category)}
                </span>
                <span className="text-foreground">{activeSize}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2.5">
                {product.sizes.map((size) => {
                  const selected = size === activeSize;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      aria-pressed={selected}
                      className={`min-w-[48px] border px-3.5 py-2 text-xs uppercase tracking-[0.14em] transition-colors ${
                        selected
                          ? "border-foreground bg-foreground text-background"
                          : "border-hairline text-foreground hover:border-foreground"
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Quantity & Actions */}
          <div className="mt-8 space-y-4 border-t border-hairline pt-7">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Quantity
              </span>
              <div className="inline-flex items-center border border-hairline">
                <button
                  type="button"
                  disabled={isOutOfStock || clampedQuantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="px-3.5 py-2 text-sm text-foreground transition-colors hover:bg-surface disabled:opacity-40"
                >
                  −
                </button>
                <span className="min-w-[40px] text-center text-sm text-foreground">
                  {clampedQuantity}
                </span>
                <button
                  type="button"
                  disabled={isOutOfStock || clampedQuantity >= product.stock}
                  onClick={() =>
                    setQuantity((q) => Math.min(product.stock, q + 1))
                  }
                  aria-label="Increase quantity"
                  className="px-3.5 py-2 text-sm text-foreground transition-colors hover:bg-surface disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={isOutOfStock || isAddingToCart}
                onClick={() => handleCartOrBuyNow("cart")}
                className="bg-foreground px-6 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isOutOfStock
                  ? "Out of Stock"
                  : isAddingToCart
                    ? "Adding..."
                    : "Add to Cart"}
              </button>

              <button
                type="button"
                disabled={isOutOfStock || isAddingToCart}
                onClick={() => handleCartOrBuyNow("buy_now")}
                className="border border-foreground bg-transparent px-6 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-foreground transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-40"
              >
                Buy Now
              </button>
            </div>

            <button
              type="button"
              disabled={isSavingWishlist}
              onClick={handleAddToWishlist}
              className="flex w-full items-center justify-center gap-2 border border-hairline bg-transparent px-6 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-brown transition-colors hover:border-foreground hover:text-foreground disabled:opacity-40"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.4}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 20.5s-7.5-4.7-9.5-9A5.4 5.4 0 0 1 12 6.4a5.4 5.4 0 0 1 9.5 5.1c-2 4.3-9.5 9-9.5 9Z"
                />
              </svg>
              {isSavingWishlist ? "Saving..." : "Save to Wishlist"}
            </button>

            {actionNotice ? (
              <div
                role="status"
                className="flex items-center justify-between gap-3 border border-hairline bg-surface px-4 py-3 text-xs leading-relaxed text-foreground"
              >
                <span>{actionNotice.text}</span>
                {actionNotice.href && actionNotice.linkLabel ? (
                  <Link
                    href={actionNotice.href}
                    className="shrink-0 font-medium uppercase tracking-[0.16em] underline underline-offset-4"
                  >
                    {actionNotice.linkLabel}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Category-Specific Specifications */}
          {specEntries.length > 0 ? (
            <section className="mt-10 border-t border-hairline pt-7">
              <h2 className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
                Specifications
              </h2>
              <dl className="mt-4 divide-y divide-hairline border-y border-hairline">
                {specEntries.map(([key, value]) => (
                  <div
                    key={key}
                    className="flex items-baseline justify-between gap-4 py-3 text-sm"
                  >
                    <dt className="text-muted-brown">{key}</dt>
                    <dd className="text-right font-medium text-foreground">
                      {formatSpecValue(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {/* Optional Size Chart */}
          {hasSizeChart && product.sizeChart ? (
            <section className="mt-8 border-t border-hairline pt-7">
              <div className="flex items-baseline justify-between">
                <h2 className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
                  Size Guide
                </h2>
                {product.sizeChart.unit ? (
                  <span className="text-[10px] uppercase tracking-[0.18em] text-muted-brown">
                    Unit: {product.sizeChart.unit}
                  </span>
                ) : null}
              </div>
              <div className="mt-4 overflow-x-auto border border-hairline">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-hairline bg-surface text-[10px] uppercase tracking-[0.16em] text-warm-taupe">
                      {product.sizeChart.headers.map((header) => (
                        <th key={header} className="px-3 py-2.5 font-medium">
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
            </section>
          ) : null}
        </div>
      </div>

      {/* Related Products */}
      {state.related.length > 0 ? (
        <section className="mt-20 border-t border-hairline pt-16">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
                From the Same Department
              </p>
              <h2 className="mt-2 font-serif text-3xl font-normal text-foreground">
                More in {product.category}
              </h2>
            </div>
            <Link
              href={`/products?category=${encodeURIComponent(product.category)}`}
              className="text-[11px] font-medium uppercase tracking-[0.2em] text-foreground underline decoration-hairline underline-offset-8 hover:text-muted-brown"
            >
              View All {product.category}
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {state.related.map((item) => (
              <ProductCard key={item._id} product={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
