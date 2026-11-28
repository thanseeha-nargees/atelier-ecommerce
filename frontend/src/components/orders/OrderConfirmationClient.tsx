"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { downloadOrderInvoicePdf, fetchOrderById } from "@/lib/api/orders";
import {
  getAuthSessionSnapshot,
  getCustomerSession,
  getServerAuthSessionSnapshot,
  subscribeToAuthChange,
} from "@/lib/auth/storage";
import { formatPrice } from "@/lib/format";
import type { AuthUser } from "@/types/auth";
import type { Order, PaymentMethod } from "@/types/order";

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  upi: "UPI",
  credit_card: "Credit Card",
  debit_card: "Debit Card",
  netbanking: "Net Banking",
  cod: "Cash on Delivery",
};

export function OrderConfirmationClient() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const orderId = params?.id ?? "";

  const sessionSnapshot = useSyncExternalStore(
    subscribeToAuthChange,
    getAuthSessionSnapshot,
    getServerAuthSessionSnapshot,
  );
  const user: AuthUser | null = sessionSnapshot
    ? (JSON.parse(sessionSnapshot) as AuthUser)
    : null;
  const isCustomer = user?.role === "customer";

  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [state, setState] = useState<{
    loaded: boolean;
    order: Order | null;
    error: string | null;
  }>({ loaded: false, order: null, error: null });

  useEffect(() => {
    if (!sessionSnapshot) {
      router.replace(`/login?redirect=/orders/${encodeURIComponent(orderId)}`);
    }
  }, [sessionSnapshot, orderId, router]);

  useEffect(() => {
    const session = getCustomerSession();
    if (!session || !orderId) return;

    const controller = new AbortController();
    fetchOrderById(session.token, orderId, controller.signal)
      .then((order) => {
        setState({ loaded: true, order, error: null });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState({
          loaded: true,
          order: null,
          error:
            err instanceof Error ? err.message : "Unable to load order details.",
        });
      });

    return () => controller.abort();
  }, [isCustomer, orderId]);

  async function handleDownloadInvoice(order: Order) {
    const session = getCustomerSession();
    if (!session) return;

    setIsDownloading(true);
    setDownloadError(null);

    try {
      const blob = await downloadOrderInvoicePdf(session.token, order._id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ATELIER-Invoice-${order.orderNumber}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setDownloadError(
        err instanceof Error ? err.message : "Unable to download invoice.",
      );
    } finally {
      setIsDownloading(false);
    }
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-24 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
          Redirecting to Sign In...
        </p>
      </div>
    );
  }

  if (!state.loaded) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-6 py-16">
        <div className="h-28 w-full animate-pulse bg-surface" />
        <div className="h-64 w-full animate-pulse bg-surface" />
      </div>
    );
  }

  if (state.error || !state.order) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-20 text-center">
        <h1 className="font-serif text-3xl text-foreground">Order Unavailable</h1>
        <p className="mt-3 text-sm text-muted-brown">
          {state.error ?? "We could not locate this order."}
        </p>
        <Link
          href="/products"
          className="mt-8 inline-block bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background"
        >
          Continue Shopping
        </Link>
      </div>
    );
  }

  const { order } = state;

  return (
    <div className="mx-auto max-w-4xl px-6 py-12 lg:px-10 lg:py-16">
      {/* Confirmation Header */}
      <div className="border-b border-hairline pb-10 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
          Order Confirmed
        </p>
        <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-foreground sm:text-5xl">
          Thank You, {order.shippingAddress.fullName}
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted-brown">
          Your order has been received by the ATELIER house. Estimated delivery:{" "}
          <span className="text-foreground">{order.estimatedDelivery}</span>.
        </p>

        <div className="mt-8 inline-grid grid-cols-2 gap-6 border border-hairline bg-surface/50 px-6 py-4 text-left sm:grid-cols-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-warm-taupe">
              Order Reference
            </p>
            <p className="mt-1 text-xs font-medium text-foreground">
              {order.orderNumber}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-warm-taupe">
              Invoice Number
            </p>
            <p className="mt-1 text-xs font-medium text-foreground">
              {order.invoiceNumber ?? "Available"}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-warm-taupe">
              Payment Method
            </p>
            <p className="mt-1 text-xs font-medium text-foreground">
              {PAYMENT_METHOD_LABELS[order.paymentMethod]}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-warm-taupe">
              Payment Status
            </p>
            <p className="mt-1 text-xs font-medium uppercase tracking-[0.12em] text-foreground">
              {order.paymentStatus}
            </p>
          </div>
        </div>
      </div>

      {/* Items & Delivery Address */}
      <div className="mt-10 grid grid-cols-1 gap-10 md:grid-cols-12">
        <div className="md:col-span-7">
          <h2 className="font-serif text-2xl font-normal text-foreground">
            Order Details
          </h2>
          <ul className="mt-4 divide-y divide-hairline border-y border-hairline">
            {order.items.map((item, idx) => (
              <li key={`${item.product}-${idx}`} className="flex gap-4 py-4">
                <div className="relative h-20 w-16 shrink-0 overflow-hidden bg-surface">
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt={item.name}
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <Link
                      href={`/products/${encodeURIComponent(item.slug)}`}
                      className="font-serif text-lg text-foreground hover:text-muted-brown"
                    >
                      {item.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-brown">
                      {[item.color, item.size, `Qty ${item.quantity}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <p className="text-sm font-medium text-foreground">
                    {formatPrice(item.lineTotal)}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <dl className="mt-5 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-brown">Subtotal</dt>
              <dd className="text-foreground">{formatPrice(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-brown">Shipping</dt>
              <dd className="text-foreground">
                {order.shippingCharge === 0
                  ? "Complimentary"
                  : formatPrice(order.shippingCharge)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-hairline pt-3 text-base font-medium text-foreground">
              <dt>Total</dt>
              <dd>{formatPrice(order.total)}</dd>
            </div>
          </dl>
        </div>

        <div className="md:col-span-5">
          <div className="border border-hairline bg-surface/40 p-6">
            <h2 className="font-serif text-2xl font-normal text-foreground">
              Delivery Address
            </h2>
            <address className="mt-4 space-y-1 text-sm not-italic leading-relaxed text-muted-brown">
              <p className="font-medium text-foreground">
                {order.shippingAddress.fullName}
              </p>
              <p>{order.shippingAddress.houseApartment}</p>
              <p>{order.shippingAddress.streetArea}</p>
              <p>
                {order.shippingAddress.city}, {order.shippingAddress.state} —{" "}
                {order.shippingAddress.pinCode}
              </p>
              <p className="pt-2 text-xs text-foreground">
                Phone: {order.shippingAddress.phone}
              </p>
              <p className="text-xs text-foreground">
                Email: {order.shippingAddress.email}
              </p>
            </address>
          </div>
        </div>
      </div>

      {downloadError ? (
        <p className="mt-6 text-center text-xs text-[#8B261D]">
          {downloadError}
        </p>
      ) : null}

      <div className="mt-12 flex flex-wrap items-center justify-center gap-4">
        {order.orderStatus === "confirmed" ? (
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => handleDownloadInvoice(order)}
            className="border border-foreground bg-transparent px-8 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-foreground transition-colors hover:bg-foreground hover:text-background disabled:opacity-50"
          >
            {isDownloading ? "Preparing PDF..." : "Download Invoice"}
          </button>
        ) : null}

        <Link
          href="/orders"
          className="border border-hairline px-8 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-foreground transition-colors hover:border-foreground"
        >
          My Orders
        </Link>

        <Link
          href="/products"
          className="inline-block bg-foreground px-8 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
        >
          Continue Shopping
        </Link>
      </div>
    </div>
  );
}
