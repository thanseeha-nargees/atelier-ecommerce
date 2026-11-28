"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  addToCart,
  clearCart,
  fetchCart,
  removeCartItem,
  updateCartItemQuantity,
} from "@/lib/api/cart";
import { fetchProducts } from "@/lib/api/products";
import { addToWishlist } from "@/lib/api/wishlist";
import {
  getAccessToken,
  getAuthSessionSnapshot,
  getServerAuthSessionSnapshot,
  subscribeToAuthChange,
} from "@/lib/auth/storage";
import { formatPrice, getDiscountPercentage } from "@/lib/format";
import type { AuthUser } from "@/types/auth";
import type { CartData } from "@/types/cart";
import type { Product } from "@/types/product";

const FREE_SHIPPING_THRESHOLD = 5000;
const STANDARD_SHIPPING_CHARGE = 250;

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
  const [savingWishlistId, setSavingWishlistId] = useState<string | null>(null);
  const [addingRecId, setAddingRecId] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [actionNotice, setActionNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [viewState, setViewState] = useState<CartViewState>({
    loaded: false,
    cart: { items: [], subtotal: 0, total: 0, itemCount: 0 },
    error: null,
  });

  const [catalogueProducts, setCatalogueProducts] = useState<Product[]>([]);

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

  useEffect(() => {
    if (!isCustomer) return;
    const controller = new AbortController();

    fetchProducts({ sort: "newest", page: 1, limit: 16 }, controller.signal)
      .then((res) => {
        setCatalogueProducts(
          res.data.filter(
            (p) => p.isActive && p.stock > 0 && p.images[0]?.secure_url,
          ),
        );
      })
      .catch(() => {
        // Non-critical recommendation fetch
      });

    return () => controller.abort();
  }, [isCustomer]);

  const recommendations = useMemo(() => {
    const inCartIds = new Set(
      viewState.cart.items
        .map((item) => item.product?._id)
        .filter((id): id is string => Boolean(id)),
    );
    return catalogueProducts
      .filter((product) => !inCartIds.has(product._id))
      .slice(0, 4);
  }, [catalogueProducts, viewState.cart.items]);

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
          className="mt-8 inline-block bg-burgundy-deep px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-white"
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
    setActionNotice(null);

    try {
      const updated = await updateCartItemQuantity(token, itemId, nextQty);
      setViewState({ loaded: true, cart: updated, error: null });
    } catch (err: unknown) {
      setActionNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Unable to update quantity.",
      });
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleRemoveItem(itemId: string) {
    const token = getAccessToken();
    if (!token) return;

    setBusyItemId(itemId);
    setActionNotice(null);

    try {
      const updated = await removeCartItem(token, itemId);
      setViewState({ loaded: true, cart: updated, error: null });
    } catch (err: unknown) {
      setActionNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Unable to remove item.",
      });
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleSaveToWishlist(itemId: string, productId: string, productName: string) {
    const token = getAccessToken();
    if (!token) return;

    setSavingWishlistId(itemId);
    setActionNotice(null);

    try {
      await addToWishlist(token, productId);
      const updated = await removeCartItem(token, itemId);
      setViewState({ loaded: true, cart: updated, error: null });
      setActionNotice({
        type: "success",
        text: `"${productName}" was moved to your wishlist.`,
      });
    } catch (err: unknown) {
      setActionNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to save item to wishlist.",
      });
    } finally {
      setSavingWishlistId(null);
    }
  }

  async function handleAddRecommendation(product: Product) {
    const token = getAccessToken();
    if (!token) return;

    setAddingRecId(product._id);
    setActionNotice(null);

    try {
      const updated = await addToCart(token, {
        productId: product._id,
        quantity: 1,
        color: product.colors[0]?.name,
        size: product.sizes[0],
      });
      setViewState({ loaded: true, cart: updated, error: null });
      setActionNotice({
        type: "success",
        text: `"${product.name}" has been added to your shopping bag.`,
      });
    } catch (err: unknown) {
      setActionNotice({
        type: "error",
        text:
          err instanceof Error ? err.message : "Unable to add item to bag.",
      });
    } finally {
      setAddingRecId(null);
    }
  }

  async function handleClearCart() {
    const token = getAccessToken();
    if (!token) return;

    setIsClearing(true);
    setActionNotice(null);

    try {
      const updated = await clearCart(token);
      setViewState({ loaded: true, cart: updated, error: null });
    } catch (err: unknown) {
      setActionNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Unable to clear bag.",
      });
    } finally {
      setIsClearing(false);
    }
  }

  function handleProceedToCheckout() {
    if (cart.items.length === 0) return;

    const hasUnavailable = cart.items.some((item) => !item.isAvailable);
    if (hasUnavailable) {
      setActionNotice({
        type: "error",
        text: "Please remove or adjust unavailable items before proceeding to checkout.",
      });
      return;
    }

    router.push("/checkout");
  }

  const { cart } = viewState;
  const deliveryCharge =
    cart.subtotal <= 0 || cart.subtotal >= FREE_SHIPPING_THRESHOLD
      ? 0
      : STANDARD_SHIPPING_CHARGE;
  const estimatedTotal = Number((cart.subtotal + deliveryCharge).toFixed(2));
  const remainingForFreeShipping = Math.max(
    0,
    Number((FREE_SHIPPING_THRESHOLD - cart.subtotal).toFixed(2)),
  );
  const shippingProgressPercent = Math.min(
    100,
    Math.round((cart.subtotal / FREE_SHIPPING_THRESHOLD) * 100),
  );

  return (
    <div className="bg-[#FBF9F6] text-[#1B1C1A]">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10 lg:py-14">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#615E58]"
        >
          <Link href="/" className="transition-colors hover:text-[#3D0014]">
            Home
          </Link>
          <span>/</span>
          <Link
            href="/products"
            className="transition-colors hover:text-[#3D0014]"
          >
            Collection
          </Link>
          <span>/</span>
          <span className="text-[#3D0014]">Shopping Bag</span>
        </nav>

        {/* Cart Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#D8C4A8] pb-7 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-[#5A1428]">
              Your Selection
            </p>
            <div className="mt-2.5 flex flex-wrap items-baseline gap-4">
              <h1 className="font-serif text-4xl font-normal tracking-tight text-[#1B1C1A] sm:text-5xl">
                Shopping Bag
              </h1>
              {viewState.loaded ? (
                <span className="text-xs font-medium uppercase tracking-[0.2em] text-[#615E58]">
                  ({cart.itemCount} {cart.itemCount === 1 ? "item" : "items"})
                </span>
              ) : null}
            </div>
          </div>

          {viewState.loaded && cart.items.length > 0 ? (
            <button
              type="button"
              disabled={isClearing}
              onClick={() => void handleClearCart()}
              className="self-start text-[11px] font-medium uppercase tracking-[0.18em] text-[#5A1428] underline decoration-[#D8C4A8] underline-offset-4 transition-colors hover:text-[#3D0014] disabled:opacity-50 sm:self-auto"
            >
              {isClearing ? "Clearing..." : "Clear Bag"}
            </button>
          ) : null}
        </div>

        {/* Action Feedback */}
        {actionNotice ? (
          <div
            role={actionNotice.type === "error" ? "alert" : "status"}
            className={`mt-6 border px-4 py-3 text-xs leading-relaxed ${
              actionNotice.type === "error"
                ? "border-[#3D0014]/35 bg-[#E8E2DA] text-[#3D0014]"
                : "border-[#D8C4A8] bg-[#E8E2DA]/60 text-[#1B1C1A]"
            }`}
          >
            {actionNotice.text}
          </div>
        ) : null}

        {!viewState.loaded ? (
          <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-32 w-full animate-pulse bg-[#E8E2DA]"
                />
              ))}
            </div>
            <div className="h-72 w-full animate-pulse bg-[#E8E2DA] lg:col-span-4" />
          </div>
        ) : viewState.error ? (
          <div className="mt-10 border border-[#D8C4A8] bg-[#E8E2DA]/50 px-6 py-16 text-center">
            <p className="text-sm text-[#615E58]">{viewState.error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="mt-6 rounded-md bg-[#3D0014] px-7 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-white transition-colors hover:bg-[#5A1428]"
            >
              Try Again
            </button>
          </div>
        ) : cart.items.length === 0 ? (
          /* Empty Cart State */
          <div className="mt-10 border border-[#D8C4A8] bg-[#E8E2DA]/45 px-6 py-20 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-[#5A1428]">
              Empty Shopping Bag
            </p>
            <h2 className="mt-3 font-serif text-3xl font-normal text-[#1B1C1A] sm:text-4xl">
              Your Shopping Bag is Empty
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[#615E58]">
              Explore our active collection across Clothing, Watches, Footwear,
              Home &amp; Living, Beauty Products, and Bags.
            </p>
            <Link
              href="/products"
              className="mt-8 inline-block rounded-md bg-[#3D0014] px-8 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-[#5A1428]"
            >
              Continue Shopping
            </Link>
          </div>
        ) : (
          <>
            {/* Complimentary Shipping Progress */}
            <div className="mt-8 border border-[#D8C4A8] bg-[#E8E2DA]/45 p-5">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <p className="text-xs font-medium tracking-wide text-[#1B1C1A]">
                  {remainingForFreeShipping === 0 ? (
                    <span className="text-[#3D0014]">
                      Complimentary Insured Delivery unlocked for your order.
                    </span>
                  ) : (
                    <>
                      Add{" "}
                      <span className="font-semibold text-[#3D0014]">
                        {formatPrice(remainingForFreeShipping)}
                      </span>{" "}
                      more to unlock Complimentary Delivery (orders ₹5,000+).
                    </>
                  )}
                </p>
                <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#615E58]">
                  {shippingProgressPercent}% of ₹5,000
                </span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden bg-[#D8C4A8]/50">
                <div
                  className="h-full bg-[#3D0014] transition-all duration-300"
                  style={{ width: `${shippingProgressPercent}%` }}
                />
              </div>
            </div>

            {/* Editorial Cart Grid */}
            <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Left: Dynamic Cart Items */}
              <div className="divide-y divide-[#D8C4A8] border-y border-[#D8C4A8] lg:col-span-8">
                {cart.items.map((item) => {
                  const product = item.product;
                  const colorImg =
                    item.color && product
                      ? product.images.find(
                          (img) =>
                            img.color?.trim().toLowerCase() ===
                            item.color!.trim().toLowerCase(),
                        )
                      : undefined;
                  const thumb = colorImg?.secure_url ?? product?.images[0]?.secure_url;
                  const isBusy =
                    busyItemId === item.id || savingWishlistId === item.id;
                  const hasDiscount =
                    product &&
                    product.discountPrice !== undefined &&
                    product.discountPrice < product.price;

                  return (
                    <article
                      key={item.id}
                      className="flex flex-col gap-5 py-6 sm:flex-row sm:items-start sm:justify-between"
                    >
                      {/* Two-column row on mobile: image + details */}
                      <div className="flex gap-4 sm:gap-5">
                        <Link
                          href={
                            product
                              ? `/products/${encodeURIComponent(product.slug)}`
                              : "/products"
                          }
                          className="relative h-32 w-24 shrink-0 overflow-hidden border border-[#D8C4A8]/70 bg-[#E8E2DA] sm:h-36 sm:w-28"
                        >
                          {thumb ? (
                            <Image
                              src={thumb}
                              alt={product?.name ?? "Product image"}
                              fill
                              sizes="112px"
                              className="object-cover"
                            />
                          ) : null}
                        </Link>

                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#5A1428]">
                              {product
                                ? product.brand
                                  ? `${product.brand} · ${product.category}`
                                  : product.category
                                : "Archived Item"}
                            </p>

                            {product ? (
                              <Link
                                href={`/products/${encodeURIComponent(product.slug)}`}
                                className="mt-1 block font-serif text-lg leading-snug text-[#1B1C1A] transition-colors hover:text-[#3D0014] sm:text-xl"
                              >
                                {product.name}
                              </Link>
                            ) : (
                              <p className="mt-1 font-serif text-lg text-[#615E58]">
                                Unavailable Product
                              </p>
                            )}

                            {/* Price & Discount */}
                            <div className="mt-1.5 flex flex-wrap items-baseline gap-2 text-xs sm:text-sm">
                              {hasDiscount ? (
                                <>
                                  <span className="font-medium text-[#3D0014]">
                                    {formatPrice(item.unitPrice)}
                                  </span>
                                  <span className="text-xs text-[#615E58] line-through">
                                    {formatPrice(product.price)}
                                  </span>
                                </>
                              ) : (
                                <span className="font-medium text-[#1B1C1A]">
                                  {formatPrice(item.unitPrice)}
                                </span>
                              )}
                            </div>

                            {/* Selected Variants */}
                            {(item.color || item.size) && (
                              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#615E58]">
                                {item.color ? (
                                  <span>Colour: {item.color}</span>
                                ) : null}
                                {item.size ? (
                                  <span>Size: {item.size}</span>
                                ) : null}
                              </div>
                            )}

                            {!item.isAvailable ? (
                              <p className="mt-2 text-xs font-medium text-[#3D0014]">
                                Currently unavailable or exceeds available stock.
                              </p>
                            ) : null}
                          </div>

                          {/* Row Actions: Save to Wishlist + Remove */}
                          <div className="mt-4 flex flex-wrap items-center gap-5">
                            {product ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleSaveToWishlist(
                                    item.id,
                                    product._id,
                                    product.name,
                                  )
                                }
                                className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#5A1428] underline decoration-[#D8C4A8] underline-offset-4 transition-colors hover:text-[#3D0014] disabled:opacity-40"
                              >
                                {savingWishlistId === item.id
                                  ? "Saving..."
                                  : "Save to Wishlist"}
                              </button>
                            ) : null}

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRemoveItem(item.id)}
                              className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#615E58] underline decoration-[#D8C4A8] underline-offset-4 transition-colors hover:text-[#3D0014] disabled:opacity-40"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Quantity & Line Total */}
                      <div className="flex items-center justify-between gap-6 border-t border-[#D8C4A8]/50 pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                        <p className="font-serif text-lg font-medium text-[#1B1C1A]">
                          {formatPrice(item.lineTotal)}
                        </p>

                        <div className="inline-flex items-center overflow-hidden rounded-md border border-[#D8C4A8] bg-[#FBF9F6]">
                          <button
                            type="button"
                            disabled={isBusy || item.quantity <= 1}
                            onClick={() =>
                              void handleQuantityChange(
                                item.id,
                                item.quantity - 1,
                              )
                            }
                            aria-label="Decrease quantity"
                            className="px-3 py-1.5 text-sm text-[#1B1C1A] transition-colors hover:bg-[#E8E2DA] disabled:opacity-40"
                          >
                            −
                          </button>
                          <span className="min-w-[34px] text-center text-xs font-medium tabular-nums text-[#1B1C1A]">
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
                              void handleQuantityChange(
                                item.id,
                                item.quantity + 1,
                              )
                            }
                            aria-label="Increase quantity"
                            className="px-3 py-1.5 text-sm text-[#1B1C1A] transition-colors hover:bg-[#E8E2DA] disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Right: Structured Order Summary */}
              <aside className="lg:col-span-4">
                <div className="border border-[#D8C4A8] bg-[#E8E2DA]/55 p-6 sm:p-7 lg:sticky lg:top-28">
                  <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-[#5A1428]">
                    Summary
                  </p>
                  <h2 className="mt-2 font-serif text-2xl font-normal text-[#1B1C1A]">
                    Order Summary
                  </h2>

                  <dl className="mt-6 space-y-3 border-b border-[#D8C4A8] pb-5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-[#615E58]">Subtotal</dt>
                      <dd className="font-medium text-[#1B1C1A]">
                        {formatPrice(cart.subtotal)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#615E58]">Delivery</dt>
                      <dd className="font-medium text-[#1B1C1A]">
                        {deliveryCharge === 0
                          ? "₹0 (Complimentary)"
                          : formatPrice(deliveryCharge)}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-5 flex items-baseline justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#615E58]">
                      Estimated Total
                    </span>
                    <span className="font-serif text-2xl font-normal text-[#3D0014]">
                      {formatPrice(estimatedTotal)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleProceedToCheckout}
                    className="mt-7 w-full rounded-md bg-[#3D0014] px-6 py-4 text-[11px] font-medium uppercase tracking-[0.22em] text-[#FFFFFF] transition-colors hover:bg-[#5A1428]"
                  >
                    PROCEED TO SECURE CHECKOUT
                  </button>

                  <Link
                    href="/products"
                    className="mt-4 block text-center text-[11px] font-medium uppercase tracking-[0.2em] text-[#5A1428] underline decoration-[#D8C4A8] underline-offset-4 transition-colors hover:text-[#3D0014]"
                  >
                    Continue Shopping
                  </Link>

                  <div className="mt-6 border-t border-[#D8C4A8] pt-4 text-[11px] leading-relaxed text-[#615E58]">
                    <p>• Estimated delivery: 3–5 business days.</p>
                    <p>• Supports Razorpay (UPI, Cards, Net Banking) &amp; COD.</p>
                  </div>
                </div>
              </aside>
            </div>
          </>
        )}

        {/* Dynamic Recommendations ("Pairs Exquisitely With") */}
        {viewState.loaded && recommendations.length > 0 ? (
          <section className="mt-20 border-t border-[#D8C4A8] pt-14">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.26em] text-[#5A1428]">
                  Curated For You
                </p>
                <h2 className="mt-2 font-serif text-3xl font-normal text-[#1B1C1A]">
                  Pairs Exquisitely With
                </h2>
              </div>
              <Link
                href="/products"
                className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#5A1428] underline decoration-[#D8C4A8] underline-offset-8 hover:text-[#3D0014]"
              >
                Explore All →
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
              {recommendations.map((product) => {
                const img = product.images[0];
                const discount = getDiscountPercentage(
                  product.price,
                  product.discountPrice,
                );
                const hasDiscount =
                  discount !== null && product.discountPrice !== undefined;
                const detailHref = `/products/${encodeURIComponent(product.slug)}`;
                const isAddingThis = addingRecId === product._id;

                return (
                  <article
                    key={product._id}
                    className="group flex flex-col border border-[#D8C4A8]/70 bg-[#FBF9F6] p-3"
                  >
                    <Link
                      href={detailHref}
                      className="relative aspect-[3/4] w-full overflow-hidden bg-[#E8E2DA]"
                    >
                      {img?.secure_url ? (
                        <Image
                          src={img.secure_url}
                          alt={img.alt || product.name}
                          fill
                          sizes="(max-width: 640px) 50vw, 25vw"
                          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                        />
                      ) : null}
                      {hasDiscount ? (
                        <span className="absolute left-2.5 top-2.5 bg-[#5A1428] px-2 py-0.5 text-[9px] font-medium uppercase tracking-[0.18em] text-white">
                          -{discount}%
                        </span>
                      ) : null}
                    </Link>

                    <Link href={detailHref} className="mt-3 block flex-1">
                      <p className="truncate text-[10px] font-medium uppercase tracking-[0.18em] text-[#615E58]">
                        {product.brand
                          ? `${product.brand} · ${product.category}`
                          : product.category}
                      </p>
                      <h3 className="mt-1 line-clamp-2 font-serif text-base leading-snug text-[#1B1C1A] group-hover:text-[#3D0014]">
                        {product.name}
                      </h3>
                      <div className="mt-1.5 flex items-baseline gap-2 text-xs sm:text-sm">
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
                    </Link>

                    <button
                      type="button"
                      disabled={isAddingThis}
                      onClick={() => void handleAddRecommendation(product)}
                      className="mt-3 w-full rounded-md border border-[#5A1428]/50 bg-transparent px-3 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[#3D0014] transition-colors hover:border-[#3D0014] hover:bg-[#3D0014] hover:text-white disabled:opacity-50"
                    >
                      {isAddingThis ? "Adding..." : "Add to Bag"}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
