"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  clearCart,
  fetchCart,
  removeCartItem,
  updateCartItemQuantity,
} from "@/lib/api/cart";
import {
  getAccessToken,
  getAuthSessionSnapshot,
  getServerAuthSessionSnapshot,
  subscribeToAuthChange,
} from "@/lib/auth/storage";
import { formatPrice } from "@/lib/format";
import type { AuthUser } from "@/types/auth";
import type { CartData } from "@/types/cart";

interface CartViewState {
  loaded: boolean;
  cart: CartData;
  error: string | null;
}

export function CartClient() {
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
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [viewState, setViewState] = useState<CartViewState>({
    loaded: false,
    cart: { items: [], subtotal: 0, total: 0, itemCount: 0 },
    error: null,
  });

  useEffect(() => {
    if (!sessionSnapshot) {
      router.replace("/login?redirect=/cart");
    }
  }, [sessionSnapshot, router]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !isCustomer) return;

    const controller = new AbortController();
    fetchCart(token, controller.signal)
      .then((cart) => {
        setViewState({ loaded: true, cart, error: null });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setViewState({
          loaded: true,
          cart: { items: [], subtotal: 0, total: 0, itemCount: 0 },
          error:
            err instanceof Error ? err.message : "Unable to load shopping bag.",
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
          Shopping bag features are available to signed-in customer accounts.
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

  async function handleQuantityChange(itemId: string, nextQty: number) {
    const token = getAccessToken();
    if (!token || nextQty < 1) return;

    setBusyItemId(itemId);
    setActionError(null);

    try {
      const updated = await updateCartItemQuantity(token, itemId, nextQty);
      setViewState({ loaded: true, cart: updated, error: null });
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Unable to update quantity.",
      );
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleRemoveItem(itemId: string) {
    const token = getAccessToken();
    if (!token) return;

    setBusyItemId(itemId);
    setActionError(null);

    try {
      const updated = await removeCartItem(token, itemId);
      setViewState({ loaded: true, cart: updated, error: null });
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Unable to remove item.",
      );
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleClearCart() {
    const token = getAccessToken();
    if (!token) return;

    setIsClearing(true);
    setActionError(null);

    try {
      const updated = await clearCart(token);
      setViewState({ loaded: true, cart: updated, error: null });
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Unable to clear bag.",
      );
    } finally {
      setIsClearing(false);
    }
  }

  const { cart } = viewState;

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10 lg:py-16">
      <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-8 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
            Your Selection
          </p>
          <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-foreground sm:text-5xl">
            Shopping Bag
          </h1>
        </div>
        {viewState.loaded && cart.items.length > 0 ? (
          <button
            type="button"
            disabled={isClearing}
            onClick={handleClearCart}
            className="self-start text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown underline decoration-hairline underline-offset-4 hover:text-foreground disabled:opacity-50 sm:self-auto"
          >
            {isClearing ? "Clearing..." : "Clear Bag"}
          </button>
        ) : null}
      </div>

      {actionError ? (
        <div
          role="alert"
          className="mt-6 border border-foreground/30 bg-surface px-4 py-3 text-xs text-foreground"
        >
          {actionError}
        </div>
      ) : null}

      {!viewState.loaded ? (
        <div className="mt-10 space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-28 w-full animate-pulse bg-surface" />
          ))}
        </div>
      ) : viewState.error ? (
        <div className="mt-10 border border-hairline bg-surface px-6 py-16 text-center">
          <p className="text-sm text-muted-brown">{viewState.error}</p>
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="mt-6 bg-foreground px-6 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-background"
          >
            Try Again
          </button>
        </div>
      ) : cart.items.length === 0 ? (
        <div className="mt-12 border border-hairline bg-surface px-6 py-20 text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
            Empty Bag
          </p>
          <h2 className="mt-3 font-serif text-3xl font-normal text-foreground">
            Your Shopping Bag is Empty
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted-brown">
            Explore our seven departments to discover tailored apparel,
            horology, leathercraft, and home objects.
          </p>
          <Link
            href="/products"
            className="mt-8 inline-block bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
          >
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Items List */}
          <div className="divide-y divide-hairline border-y border-hairline lg:col-span-8">
            {cart.items.map((item) => {
              const product = item.product;
              const thumb = product?.images[0]?.secure_url;
              const isBusy = busyItemId === item.id;

              return (
                <article
                  key={item.id}
                  className="flex flex-col gap-5 py-6 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex gap-5">
                    <div className="relative h-28 w-22 shrink-0 overflow-hidden bg-surface">
                      {thumb ? (
                        <Image
                          src={thumb}
                          alt={product?.name ?? "Product image"}
                          fill
                          sizes="88px"
                          className="object-cover"
                        />
                      ) : null}
                    </div>

                    <div className="flex flex-col justify-between py-0.5">
                      <div>
                        <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                          {product?.category ?? "Archived Item"}
                        </p>
                        {product ? (
                          <Link
                            href={`/products/${encodeURIComponent(product.slug)}`}
                            className="mt-1 block font-serif text-xl text-foreground hover:text-muted-brown"
                          >
                            {product.name}
                          </Link>
                        ) : (
                          <p className="mt-1 font-serif text-xl text-muted-brown">
                            Unavailable Product
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-brown">
                          {item.color ? <span>Colour: {item.color}</span> : null}
                          {item.size ? <span>Size: {item.size}</span> : null}
                          <span>Unit: {formatPrice(item.unitPrice)}</span>
                        </div>
                        {!item.isAvailable ? (
                          <p className="mt-1.5 text-xs text-foreground">
                            Currently unavailable or exceeds available stock.
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemoveItem(item.id)}
                        className="mt-3 self-start text-[10px] font-medium uppercase tracking-[0.18em] text-muted-brown underline decoration-hairline underline-offset-4 hover:text-foreground disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-6 sm:flex-col sm:items-end">
                    <p className="text-base font-medium text-foreground">
                      {formatPrice(item.lineTotal)}
                    </p>

                    <div className="inline-flex items-center border border-hairline">
                      <button
                        type="button"
                        disabled={isBusy || item.quantity <= 1}
                        onClick={() =>
                          handleQuantityChange(item.id, item.quantity - 1)
                        }
                        aria-label="Decrease quantity"
                        className="px-3 py-1.5 text-sm text-foreground hover:bg-surface disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="min-w-[34px] text-center text-xs text-foreground">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={
                          isBusy ||
                          !product ||
                          item.quantity >= product.stock
                        }
                        onClick={() =>
                          handleQuantityChange(item.id, item.quantity + 1)
                        }
                        aria-label="Increase quantity"
                        className="px-3 py-1.5 text-sm text-foreground hover:bg-surface disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Order Summary */}
          <aside className="lg:col-span-4">
            <div className="border border-hairline bg-surface/50 p-7">
              <h2 className="font-serif text-2xl font-normal text-foreground">
                Order Summary
              </h2>

              <dl className="mt-6 space-y-3 border-b border-hairline pb-5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-brown">
                    Subtotal ({cart.itemCount}{" "}
                    {cart.itemCount === 1 ? "item" : "items"})
                  </dt>
                  <dd className="font-medium text-foreground">
                    {formatPrice(cart.subtotal)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-brown">Shipping</dt>
                  <dd className="text-muted-brown">Calculated at checkout</dd>
                </div>
              </dl>

              <div className="mt-5 flex justify-between text-base font-medium text-foreground">
                <span>Total</span>
                <span>{formatPrice(cart.total)}</span>
              </div>

              <div className="mt-8 space-y-3">
                <Link
                  href="/checkout"
                  className="block w-full bg-foreground px-6 py-3.5 text-center text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
                >
                  Proceed to Checkout
                </Link>

                <Link
                  href="/products"
                  className="block w-full border border-hairline px-6 py-3 text-center text-[11px] font-medium uppercase tracking-[0.2em] text-foreground transition-colors hover:border-foreground"
                >
                  Continue Shopping
                </Link>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
