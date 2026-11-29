"use client";

import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { addToCart } from "@/lib/api/cart";
import { fetchWishlist, removeFromWishlist } from "@/lib/api/wishlist";
import {
  getAccessToken,
  getAuthSessionSnapshot,
  getServerAuthSessionSnapshot,
  subscribeToAuthChange,
} from "@/lib/auth/storage";
import { formatPrice, getDiscountPercentage } from "@/lib/format";
import type { AuthUser } from "@/types/auth";
import type { Product } from "@/types/product";

interface WishlistViewState {
  loaded: boolean;
  products: Product[];
  error: string | null;
}

export function WishlistClient() {
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const sessionSnapshot = useSyncExternalStore(
    subscribeToAuthChange,
    getAuthSessionSnapshot,
    getServerAuthSessionSnapshot,
  );

  const user: AuthUser | null = sessionSnapshot
    ? (JSON.parse(sessionSnapshot) as AuthUser)
    : null;
  const isCustomer = user?.role === "customer";

  const [reloadTick, setReloadTick] = useState(0);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [addedProductIds, setAddedProductIds] = useState<Set<string>>(
    new Set(),
  );
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [viewState, setViewState] = useState<WishlistViewState>({
    loaded: false,
    products: [],
    error: null,
  });

  useEffect(() => {
    if (!sessionSnapshot) {
      router.replace("/login?redirect=/wishlist");
    }
  }, [sessionSnapshot, router]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !isCustomer) return;

    const controller = new AbortController();
    fetchWishlist(token, controller.signal)
      .then((data) => {
        setViewState({ loaded: true, products: data.products, error: null });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setViewState({
          loaded: true,
          products: [],
          error:
            err instanceof Error ? err.message : "Unable to load wishlist.",
        });
      });

    return () => controller.abort();
  }, [isCustomer, reloadTick]);

  if (!user) {
    return (
      <div className="bg-[#FBF9F6]">
        <div className="mx-auto max-w-7xl px-6 py-24 text-center lg:px-10">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#615E58]">
            Redirecting to Sign In...
          </p>
        </div>
      </div>
    );
  }

  if (!isCustomer) {
    return (
      <div className="bg-[#FBF9F6]">
        <div className="mx-auto max-w-2xl px-6 py-20 text-center lg:px-10">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#5A1428]">
            ATELIER Account
          </p>
          <h1 className="mt-3 font-serif text-3xl font-normal text-[#1B1C1A]">
            Customer Account Required
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#615E58]">
            Wishlist features are available to signed-in customer accounts.
          </p>
          <Link
            href="/products"
            className="mt-8 inline-block rounded-md bg-[#3D0014] px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-[#FBF9F6] transition-colors hover:bg-[#5A1428]"
          >
            Explore Collection
          </Link>
        </div>
      </div>
    );
  }

  async function handleRemove(product: Product) {
    const token = getAccessToken();
    if (!token) {
      router.push("/login?redirect=/wishlist");
      return;
    }

    setBusyProductId(product._id);
    setActionError(null);
    setActionMessage(null);

    try {
      const updated = await removeFromWishlist(token, product._id);
      setViewState({ loaded: true, products: updated.products, error: null });
      setActionMessage(`"${product.name}" has been removed from your wishlist.`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Unable to remove item.",
      );
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleAddToBag(product: Product) {
    if (product.stock <= 0) return;

    const token = getAccessToken();
    const defaultColor = product.colors[0]?.name;
    const defaultSize = product.sizes[0];

    if (!token) {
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

    setBusyProductId(product._id);
    setActionError(null);
    setActionMessage(null);

    try {
      await addToCart(token, {
        productId: product._id,
        quantity: 1,
        color: defaultColor,
        size: defaultSize,
      });
      setAddedProductIds((prev) => new Set(prev).add(product._id));
      setActionMessage(`"${product.name}" has been added to your shopping bag.`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Unable to add item to bag.",
      );
    } finally {
      setBusyProductId(null);
    }
  }

  return (
    <div className="bg-[#FBF9F6] text-[#1B1C1A]">
      {/* Editorial Wishlist Header */}
      <section className="border-b border-[#D8C4A8] px-4 pb-8 pt-8 sm:px-6 lg:px-10 lg:pb-12 lg:pt-12">
        <div className="mx-auto max-w-7xl">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#615E58]"
          >
            <Link href="/" className="transition-colors hover:text-[#3D0014]">
              Home
            </Link>
            <span>/</span>
            <span className="text-[#5A1428]">Wishlist</span>
          </nav>

          <div className="mt-5 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-[#5A1428]">
                Saved Pieces
              </p>
              <h1 className="mt-2 font-serif text-4xl font-normal tracking-tight text-[#1B1C1A] sm:text-5xl">
                YOUR WISHLIST
              </h1>
              <p className="mt-3 text-sm leading-7 text-[#615E58] sm:text-base">
                Pieces you&apos;ve saved for later.
              </p>
            </div>

            {viewState.loaded && !viewState.error ? (
              <p className="shrink-0 text-[11px] font-medium uppercase tracking-[0.22em] text-[#5A1428]">
                {viewState.products.length}{" "}
                {viewState.products.length === 1 ? "Piece" : "Pieces"}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10 lg:py-14">
        {actionMessage ? (
          <div
            role="status"
            className="mb-8 flex flex-wrap items-center justify-between gap-4 border border-[#D8C4A8] bg-[#E8E2DA]/55 px-4 py-3 text-xs text-[#1B1C1A]"
          >
            <span>{actionMessage}</span>
            <Link
              href="/cart"
              className="font-medium uppercase tracking-[0.18em] text-[#3D0014] underline underline-offset-4 transition-opacity hover:opacity-75"
            >
              View Bag
            </Link>
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            className="mb-8 border border-[#3D0014]/30 bg-[#E8E2DA]/60 px-4 py-3 text-xs text-[#3D0014]"
          >
            {actionError}
          </div>
        ) : null}

        {!viewState.loaded ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-8">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="flex flex-col">
                <div className="aspect-[3/4] w-full animate-pulse bg-[#E8E2DA]" />
                <div className="mt-3 h-3 w-20 animate-pulse bg-[#E8E2DA]" />
                <div className="mt-2 h-5 w-3/4 animate-pulse bg-[#E8E2DA]" />
                <div className="mt-2 h-4 w-16 animate-pulse bg-[#E8E2DA]" />
              </div>
            ))}
          </div>
        ) : viewState.error ? (
          <div className="border border-[#D8C4A8] bg-[#E8E2DA]/40 px-6 py-16 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#5A1428]">
              Connection Notice
            </p>
            <h2 className="mt-3 font-serif text-2xl font-normal text-[#1B1C1A]">
              Unable to Load Your Wishlist
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#615E58]">
              {viewState.error}
            </p>
            <button
              type="button"
              onClick={() => {
                setViewState((prev) => ({ ...prev, loaded: false, error: null }));
                setReloadTick((t) => t + 1);
              }}
              className="mt-8 rounded-md bg-[#3D0014] px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-[#FBF9F6] transition-colors hover:bg-[#5A1428]"
            >
              Try Again
            </button>
          </div>
        ) : viewState.products.length === 0 ? (
          <div className="border border-[#D8C4A8] bg-[#E8E2DA]/35 px-6 py-20 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#5A1428]">
              No Saved Pieces
            </p>
            <h2 className="mt-3 font-serif text-3xl font-normal text-[#1B1C1A]">
              Your Wishlist is Empty
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[#615E58]">
              Save garments, timepieces, footwear, and objects you wish to
              revisit while exploring the ATELIER collection.
            </p>
            <Link
              href="/products"
              className="mt-8 inline-block rounded-md bg-[#3D0014] px-8 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-[#FBF9F6] transition-colors hover:bg-[#5A1428]"
            >
              EXPLORE COLLECTION
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-8 lg:gap-y-12">
            {viewState.products.map((product, index) => {
              const primaryImage = product.images[0];
              const discountPercent = getDiscountPercentage(
                product.price,
                product.discountPrice,
              );
              const hasDiscount =
                discountPercent !== null && product.discountPrice !== undefined;
              const detailHref = `/products/${encodeURIComponent(product.slug)}`;
              const isBusy = busyProductId === product._id;
              const outOfStock = product.stock <= 0;
              const isAdded = addedProductIds.has(product._id);

              return (
                <motion.article
                  key={product._id}
                  initial={
                    prefersReducedMotion
                      ? false
                      : { opacity: 0, y: 22, scale: 0.96 }
                  }
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, amount: "some" }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                  transition={{
                    duration: 0.45,
                    delay: prefersReducedMotion ? 0 : Math.min(index % 2, 1) * 0.05,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group flex flex-col"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-[#E5DACB]/60 bg-[#E8E2DA]">
                    <Link
                      href={detailHref}
                      className="relative block h-full w-full"
                    >
                      {primaryImage?.secure_url ? (
                        <Image
                          src={primaryImage.secure_url}
                          alt={primaryImage.alt || product.name}
                          fill
                          preload={index === 0}
                          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
                          className="object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : null}
                    </Link>

                    {hasDiscount ? (
                      <span className="absolute left-2.5 top-2.5 bg-[#3D0014] px-2 py-0.5 text-[9px] font-medium uppercase tracking-[0.18em] text-[#FBF9F6] sm:left-3 sm:top-3 sm:px-2.5 sm:py-1 sm:text-[10px]">
                        -{discountPercent}%
                      </span>
                    ) : null}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRemove(product)}
                      aria-label={`Remove ${product.name} from wishlist`}
                      title="Remove from wishlist"
                      className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-md border border-[#D8C4A8] bg-[#FBF9F6]/95 text-[#3D0014] transition-colors hover:bg-[#3D0014] hover:text-[#FBF9F6] disabled:opacity-50 sm:right-3 sm:top-3 lg:bg-[#FBF9F6]/90 lg:backdrop-blur-sm"
                    >
                      <svg
                        className="h-3.5 w-3.5"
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

                  <div className="mt-3 flex flex-1 flex-col">
                    <Link href={detailHref} className="block">
                      <p className="truncate text-[10px] font-medium uppercase tracking-[0.18em] text-[#615E58]">
                        {product.brand
                          ? `${product.brand} · ${product.category}`
                          : product.category}
                      </p>
                      <h2 className="mt-1 line-clamp-2 font-serif text-base font-normal leading-snug text-[#1B1C1A] transition-colors group-hover:text-[#3D0014] sm:text-lg">
                        {product.name}
                      </h2>
                    </Link>

                    <div className="mt-1.5 flex flex-wrap items-baseline gap-2 text-xs sm:text-sm">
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

                    {outOfStock ? (
                      <p className="mt-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-[#5A1428]">
                        Out of Stock
                      </p>
                    ) : null}

                    <div className="mt-auto space-y-2 pt-3">
                      <button
                        type="button"
                        disabled={isBusy || outOfStock}
                        onClick={() => void handleAddToBag(product)}
                        className="w-full rounded-md bg-[#3D0014] px-3 py-2.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#FBF9F6] transition-colors hover:bg-[#5A1428] disabled:cursor-not-allowed disabled:bg-[#E8E2DA] disabled:text-[#615E58]"
                      >
                        {outOfStock
                          ? "Out of Stock"
                          : isBusy
                            ? "Adding..."
                            : isAdded
                              ? "Added to Bag"
                              : "ADD TO BAG"}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRemove(product)}
                        className="w-full rounded-md border border-[#D8C4A8] bg-transparent px-3 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-[#615E58] transition-colors hover:border-[#3D0014] hover:text-[#3D0014] disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
