"use client";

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
      <div className="mx-auto max-w-7xl px-6 py-24 text-center lg:px-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
          Redirecting to Sign In...
        </p>
      </div>
    );
  }

  if (!isCustomer) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-20 text-center lg:px-10">
        <h1 className="font-serif text-3xl font-normal text-foreground">
          Customer Account Required
        </h1>
        <p className="mt-3 text-sm text-muted-brown">
          Wishlist features are available to signed-in customer accounts.
        </p>
        <Link
          href="/products"
          className="mt-8 inline-block bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background"
        >
          Browse Collection
        </Link>
      </div>
    );
  }

  async function handleRemove(productId: string) {
    const token = getAccessToken();
    if (!token) return;

    setBusyProductId(productId);
    setActionError(null);
    setActionMessage(null);

    try {
      const updated = await removeFromWishlist(token, productId);
      setViewState({ loaded: true, products: updated.products, error: null });
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Unable to remove item.",
      );
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleMoveToCart(product: Product) {
    const token = getAccessToken();
    if (!token) return;

    setBusyProductId(product._id);
    setActionError(null);
    setActionMessage(null);

    try {
      await addToCart(token, {
        productId: product._id,
        quantity: 1,
        color: product.colors[0]?.name,
        size: product.sizes[0],
      });
      const updated = await removeFromWishlist(token, product._id);
      setViewState({ loaded: true, products: updated.products, error: null });
      setActionMessage(`"${product.name}" has been moved to your shopping bag.`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Unable to move item to bag.",
      );
    } finally {
      setBusyProductId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10 lg:py-16">
      <div className="border-b border-hairline pb-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
          Saved Pieces
        </p>
        <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-foreground sm:text-5xl">
          Wishlist
        </h1>
      </div>

      {actionMessage ? (
        <div
          role="status"
          className="mt-6 flex items-center justify-between gap-4 border border-hairline bg-surface px-4 py-3 text-xs text-foreground"
        >
          <span>{actionMessage}</span>
          <Link
            href="/cart"
            className="font-medium uppercase tracking-[0.18em] underline underline-offset-4"
          >
            View Bag
          </Link>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="mt-6 border border-foreground/30 bg-surface px-4 py-3 text-xs text-foreground"
        >
          {actionError}
        </div>
      ) : null}

      <div className="mt-10">
        {!viewState.loaded ? (
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="aspect-[4/5] w-full animate-pulse bg-surface" />
            ))}
          </div>
        ) : viewState.error ? (
          <div className="border border-hairline bg-surface px-6 py-16 text-center">
            <p className="text-sm text-muted-brown">{viewState.error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="mt-6 bg-foreground px-6 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-background"
            >
              Try Again
            </button>
          </div>
        ) : viewState.products.length === 0 ? (
          <div className="border border-hairline bg-surface px-6 py-20 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
              No Saved Pieces
            </p>
            <h2 className="mt-3 font-serif text-3xl font-normal text-foreground">
              Your Wishlist is Empty
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted-brown">
              Save pieces you wish to revisit while exploring the ATELIER
              collection.
            </p>
            <Link
              href="/products"
              className="mt-8 inline-block bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
            >
              Explore Collection
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {viewState.products.map((product) => {
              const primaryImage = product.images[0];
              const discountPercent = getDiscountPercentage(
                product.price,
                product.discountPrice,
              );
              const hasDiscount =
                discountPercent !== null && product.discountPrice !== undefined;
              const isBusy = busyProductId === product._id;
              const outOfStock = product.stock <= 0;

              return (
                <article key={product._id} className="flex flex-col">
                  <Link
                    href={`/products/${encodeURIComponent(product.slug)}`}
                    className="group block"
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden bg-surface">
                      {primaryImage?.secure_url ? (
                        <Image
                          src={primaryImage.secure_url}
                          alt={primaryImage.alt || product.name}
                          fill
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                        />
                      ) : null}

                      {hasDiscount ? (
                        <span className="absolute left-3 top-3 bg-foreground px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-background">
                          -{discountPercent}%
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-4">
                      <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                        {product.category}
                      </p>
                      <h2 className="mt-1 font-serif text-xl font-normal text-foreground group-hover:text-muted-brown">
                        {product.name}
                      </h2>
                      <div className="mt-1.5 flex items-baseline gap-2.5 text-sm">
                        {hasDiscount ? (
                          <>
                            <span className="font-medium text-foreground">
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
                    </div>
                  </Link>

                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      disabled={isBusy || outOfStock}
                      onClick={() => handleMoveToCart(product)}
                      className="w-full bg-foreground px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {outOfStock
                        ? "Out of Stock"
                        : isBusy
                          ? "Moving..."
                          : "Move to Bag"}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRemove(product._id)}
                      className="w-full border border-hairline px-4 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-muted-brown transition-colors hover:border-foreground hover:text-foreground disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
