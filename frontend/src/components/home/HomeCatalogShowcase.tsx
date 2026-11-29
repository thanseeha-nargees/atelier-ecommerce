"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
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
import type { Product, ProductCategory } from "@/types/product";

function HomeProductCard({
  product,
  isWishlisted,
  onToggleWishlist,
  isAboveFold = false,
  index = 0,
}: {
  product: Product;
  isWishlisted: boolean;
  onToggleWishlist: (product: Product) => Promise<void>;
  isAboveFold?: boolean;
  index?: number;
}) {
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const canHover = useCanHover();
  const [isHovered, setIsHovered] = useState(false);
  const [hasHovered, setHasHovered] = useState(false);
  const [selectedSize, setSelectedSize] = useState<string | undefined>(
    product.sizes[0],
  );
  const [isAdding, setIsAdding] = useState(false);
  const [isSavingWishlist, setIsSavingWishlist] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const primaryImage = product.images[0];
  const secondaryImage = product.images[1];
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
    const defaultSize = selectedSize ?? product.sizes[0];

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
    if (isSavingWishlist) return;
    setIsSavingWishlist(true);
    try {
      await onToggleWishlist(product);
    } finally {
      setIsSavingWishlist(false);
    }
  }

  const enableHoverMotion = canHover && !prefersReducedMotion;
  const revealDelay = canHover ? Math.min(index, 3) * 0.05 : Math.min(index % 2, 1) * 0.05;

  return (
    <motion.article
      initial={
        prefersReducedMotion ? false : { opacity: 0, y: 24, scale: 0.96 }
      }
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: "some" }}
      whileHover={enableHoverMotion ? { y: -5 } : undefined}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
      transition={{
        duration: 0.48,
        delay: prefersReducedMotion ? 0 : revealDelay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className="group flex flex-col rounded-2xl border border-[#E5DACB]/60 bg-background p-3.5 transition-colors hover:border-burgundy/40"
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
        className="relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-surface"
      >
        <Link href={detailHref} className="relative block h-full w-full">
          {primaryImage?.secure_url ? (
            <motion.div
              initial={prefersReducedMotion ? false : { scale: 1.05 }}
              whileInView={{ scale: 1 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="relative h-full w-full"
            >
              <Image
                src={primaryImage.secure_url}
                alt={primaryImage.alt || product.name}
                fill
                loading={isAboveFold ? "eager" : "lazy"}
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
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
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              className="object-cover opacity-0 transition-[transform,opacity] duration-700 ease-out group-hover:scale-105 group-hover:opacity-100"
            />
          ) : null}
        </Link>

        {hasDiscount ? (
          <span className="absolute left-3 top-3 bg-burgundy px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-white">
            -{discountPercent}%
          </span>
        ) : null}

        <motion.button
          type="button"
          whileHover={enableHoverMotion ? { scale: 1.15 } : undefined}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.85 }}
          onClick={handleWishlistClick}
          disabled={isSavingWishlist}
          aria-label={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
          title={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-md border border-hairline/80 bg-background/95 text-burgundy transition-colors hover:bg-burgundy hover:text-white disabled:opacity-60 lg:bg-background/90 lg:backdrop-blur-sm"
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

      <Link href={detailHref} className="mt-4 flex flex-1 flex-col gap-1.5">
        <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
          {product.brand
            ? `${product.brand} · ${product.category}`
            : product.category}
        </p>
        <h3 className="line-clamp-2 font-serif text-xl font-normal leading-snug text-foreground transition-colors group-hover:text-burgundy">
          {product.name}
        </h3>

        <div className="mt-auto flex items-baseline gap-2.5 pt-2 text-sm">
          {hasDiscount ? (
            <>
              <span className="font-medium text-burgundy">
                {formatPrice(product.discountPrice!)}
              </span>
              <span className="text-warm-taupe line-through">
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

      <div className="mt-4">
        <button
          type="button"
          disabled={isOutOfStock || isAdding}
          onClick={handleQuickAdd}
          className="w-full rounded-md border border-[#C8B8A6] bg-transparent px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.22em] text-[#4A2531] transition-colors hover:border-burgundy hover:bg-burgundy hover:text-white disabled:cursor-not-allowed disabled:border-hairline disabled:text-warm-taupe"
        >
          {isOutOfStock
            ? "Out of Stock"
            : isAdding
              ? "Adding..."
              : feedback ?? "Quick Add"}
        </button>
      </div>
    </motion.article>
  );
}

export function HomeCatalogShowcase() {
  const router = useRouter();
  const [reloadTick, setReloadTick] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const controller = new AbortController();

    fetchProducts({ sort: "newest", page: 1, limit: 40 }, controller.signal)
      .then((res) => {
        const validProducts = res.data.filter(
          (item) => item.isActive && item.images[0]?.secure_url,
        );
        setProducts(validProducts);
        setError(null);
        setLoaded(true);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load the ATELIER catalogue.",
        );
        setLoaded(true);
      });

    return () => controller.abort();
  }, [reloadTick]);

  useEffect(() => {
    const session = getCustomerSession();
    if (!session) return;

    const controller = new AbortController();
    fetchWishlist(session.token, controller.signal)
      .then((data) => {
        setWishlistIds(new Set(data.products.map((item) => item._id)));
      })
      .catch(() => {
        // Ignore non-critical wishlist pre-fetch failures
      });

    return () => controller.abort();
  }, []);

  const activeCategories = useMemo(() => {
    const counts = new Map<ProductCategory, number>();
    for (const product of products) {
      counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
    }

    return ATELIER_CATEGORIES.filter((cat) =>
      counts.has(cat.name as ProductCategory),
    ).map((cat) => ({
      ...cat,
      count: counts.get(cat.name as ProductCategory) ?? 0,
    }));
  }, [products]);

  const featuredProducts = useMemo(() => products.slice(0, 8), [products]);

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

  return (
    <>
      {/* Dynamic Departments Section */}
      <section id="categories" className="border-b border-hairline bg-background py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="flex flex-col justify-between gap-6 border-b border-hairline pb-8 md:flex-row md:items-end">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-burgundy">
                The Departments
              </p>
              <h2 className="mt-3 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                Curated Across{" "}
                {activeCategories.length > 0
                  ? `${activeCategories.length} Active Departments`
                  : "Our Departments"}
              </h2>
            </div>
            <Link
              href="/products"
              className="text-[11px] font-medium uppercase tracking-[0.22em] text-burgundy underline decoration-hairline underline-offset-8 transition-colors hover:text-burgundy-deep"
            >
              Browse All Pieces →
            </Link>
          </div>

          {!loaded ? (
            <div className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="aspect-[4/5] w-full animate-pulse bg-surface"
                />
              ))}
            </div>
          ) : error ? (
            <div className="mt-12 border border-hairline bg-surface/50 px-6 py-12 text-center">
              <p className="text-sm text-muted-brown">{error}</p>
              <button
                type="button"
                onClick={() => {
                  setLoaded(false);
                  setReloadTick((t) => t + 1);
                }}
                className="mt-4 rounded-md border border-burgundy px-6 py-2 text-[11px] font-medium uppercase tracking-[0.2em] text-burgundy transition-colors hover:bg-burgundy hover:text-white"
              >
                Retry
              </button>
            </div>
          ) : activeCategories.length === 0 ? (
            <div className="mt-12 border border-hairline bg-surface/50 px-6 py-12 text-center">
              <p className="font-serif text-2xl text-foreground">
                Catalogue Updates in Progress
              </p>
              <p className="mt-2 text-sm text-muted-brown">
                Active departments will appear automatically once products are published.
              </p>
            </div>
          ) : (
            <div className="mt-12 grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {activeCategories.map((category) => (
                <Link
                  key={category.slug}
                  href={`/products?category=${encodeURIComponent(category.name)}`}
                  className="group relative block overflow-hidden rounded-xl border border-hairline/70 bg-surface"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl">
                    <Image
                      src={category.image}
                      alt={category.alt}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#3D0014]/85 via-[#3D0014]/20 to-transparent transition-opacity duration-500 group-hover:opacity-95"
                    />

                    <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                      <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D8C4A8]">
                        {category.count} {category.count === 1 ? "Piece" : "Pieces"}
                      </p>
                      <div className="mt-1.5 flex items-baseline justify-between gap-4">
                        <h3 className="font-serif text-2xl font-normal text-[#FBF9F6]">
                          {category.name}
                        </h3>
                        <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D8C4A8] transition-transform duration-300 group-hover:translate-x-1">
                          Explore →
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#FBF9F6]/80">
                        {category.tagline}
                      </p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Dynamic Featured Products / New Arrivals */}
      <section
        id="featured-collection"
        className="border-b border-hairline bg-surface/60 py-20 lg:py-28"
      >
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="flex flex-col justify-between gap-6 border-b border-hairline pb-8 md:flex-row md:items-end">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-burgundy">
                New Arrivals
              </p>
              <h2 className="mt-3 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                Featured From the Catalogue
              </h2>
            </div>
            <Link
              href="/products"
              className="text-[11px] font-medium uppercase tracking-[0.22em] text-burgundy underline decoration-hairline underline-offset-8 transition-colors hover:text-burgundy-deep"
            >
              View Full Collection →
            </Link>
          </div>

          {!loaded ? (
            <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="aspect-[4/5] w-full animate-pulse bg-background"
                />
              ))}
            </div>
          ) : error ? (
            <div className="mt-12 border border-hairline bg-background px-6 py-12 text-center">
              <p className="text-sm text-muted-brown">{error}</p>
            </div>
          ) : featuredProducts.length === 0 ? (
            <div className="mt-12 border border-hairline bg-background px-6 py-12 text-center">
              <p className="font-serif text-2xl text-foreground">
                No Active Products Available
              </p>
              <p className="mt-2 text-sm text-muted-brown">
                Published pieces from our catalogue will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {featuredProducts.map((product, index) => (
                <HomeProductCard
                  key={product._id}
                  product={product}
                  isWishlisted={wishlistIds.has(product._id)}
                  onToggleWishlist={handleToggleWishlist}
                  isAboveFold={index < 4}
                  index={index}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
