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

const INVOICE_ELIGIBLE_STATUSES = new Set([
  "confirmed",
  "processing",
  "shipped",
  "delivered",
]);

function formatOrderDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

function resolveOrderBanner(order: Order): {
  eyebrow: string;
  heading: string;
  description: string;
  isPositive: boolean;
} {
  if (order.orderStatus === "cancelled") {
    return {
      eyebrow: "Order Cancelled",
      heading: "Order Cancelled",
      description: "This order has been cancelled.",
      isPositive: false,
    };
  }

  if (order.paymentStatus === "failed") {
    return {
      eyebrow: "Payment Failed",
      heading: "Payment Could Not Be Verified",
      description:
        "Your payment was not completed. Please place a new order or try another payment method.",
      isPositive: false,
    };
  }

  if (order.orderStatus === "pending_payment") {
    return {
      eyebrow: "Payment Pending",
      heading: "Awaiting Payment Verification",
      description:
        "Your order is awaiting Razorpay payment verification. Once confirmed, your invoice will be available.",
      isPositive: false,
    };
  }

  if (order.paymentMethod === "cod") {
    return {
      eyebrow: "Order Confirmed · Cash on Delivery",
      heading: `Thank You, ${order.shippingAddress.fullName}`,
      description:
        "Your Cash on Delivery order has been confirmed. Pay upon delivery.",
      isPositive: true,
    };
  }

  return {
    eyebrow: "Payment Successful · Order Confirmed",
    heading: `Thank You, ${order.shippingAddress.fullName}`,
    description:
      "Your payment has been verified and your ATELIER order is confirmed.",
    isPositive: true,
  };
}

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
      <div className="bg-[#FBF9F6] px-6 py-24 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#615E58]">
          Redirecting to Sign In...
        </p>
      </div>
    );
  }

  if (!state.loaded) {
    return (
      <div className="bg-[#FBF9F6]">
        <div className="mx-auto max-w-5xl space-y-6 px-4 py-14 sm:px-6 lg:px-10">
          <div className="h-36 w-full animate-pulse bg-[#E8E2DA]" />
          <div className="h-72 w-full animate-pulse bg-[#E8E2DA]" />
        </div>
      </div>
    );
  }

  if (state.error || !state.order) {
    return (
      <div className="bg-[#FBF9F6] px-6 py-20 text-center">
        <div className="mx-auto max-w-xl border border-[#D8C4A8] bg-[#E8E2DA]/45 px-6 py-14">
          <h1 className="font-serif text-3xl text-[#1B1C1A]">
            Order Unavailable
          </h1>
          <p className="mt-3 text-sm text-[#615E58]">
            {state.error ?? "We could not locate this order."}
          </p>
          <Link
            href="/products"
            className="mt-8 inline-block rounded-md bg-[#3D0014] px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-[#5A1428]"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  const { order } = state;
  const banner = resolveOrderBanner(order);
  const canDownloadInvoice = INVOICE_ELIGIBLE_STATUSES.has(order.orderStatus);
  const orderDate = formatOrderDate(order.createdAt);

  return (
    <div className="bg-[#FBF9F6] text-[#1B1C1A]">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-10 lg:py-14">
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
            href="/orders"
            className="transition-colors hover:text-[#3D0014]"
          >
            My Orders
          </Link>
          <span>/</span>
          <span className="text-[#3D0014]">{order.orderNumber}</span>
        </nav>

        {/* Status Header */}
        <section className="border border-[#D8C4A8] bg-[#FFFFFF]/70 px-6 py-10 text-center sm:px-10">
          <div
            className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full border ${
              banner.isPositive
                ? "border-[#3D0014] bg-[#3D0014] text-white"
                : "border-[#D8C4A8] bg-[#E8E2DA] text-[#3D0014]"
            }`}
          >
            {banner.isPositive ? (
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m4.5 12.75 6 6 9-13.5"
                />
              </svg>
            ) : (
              <span className="font-serif text-base">!</span>
            )}
          </div>

          <p className="mt-5 text-[11px] font-medium uppercase tracking-[0.26em] text-[#5A1428]">
            {banner.eyebrow}
          </p>
          <h1 className="mt-3 font-serif text-3xl font-normal tracking-tight text-[#1B1C1A] sm:text-5xl">
            {banner.heading}
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#615E58]">
            {banner.description}
            {order.estimatedDelivery ? (
              <>
                {" "}
                Estimated delivery:{" "}
                <span className="font-medium text-[#1B1C1A]">
                  {order.estimatedDelivery}
                </span>
                .
              </>
            ) : null}
          </p>

          {/* Key Order Metadata */}
          <div className="mt-8 grid grid-cols-2 gap-4 border-t border-[#D8C4A8] pt-6 text-left sm:grid-cols-4">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]">
                Order Number
              </p>
              <p className="mt-1 text-xs font-medium text-[#1B1C1A]">
                {order.orderNumber}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]">
                Order Date
              </p>
              <p className="mt-1 text-xs font-medium text-[#1B1C1A]">
                {orderDate}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]">
                Payment Method
              </p>
              <p className="mt-1 text-xs font-medium text-[#1B1C1A]">
                {PAYMENT_METHOD_LABELS[order.paymentMethod]}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]">
                Payment Status
              </p>
              <p className="mt-1 text-xs font-medium uppercase tracking-[0.14em] text-[#3D0014]">
                {order.paymentStatus}
              </p>
            </div>
          </div>
        </section>

        {/* Purchased Items & Delivery Address */}
        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left: Items & Totals */}
          <section className="lg:col-span-7">
            <div className="border border-[#D8C4A8] bg-[#FFFFFF]/70 p-6 sm:p-8">
              <div className="flex items-baseline justify-between border-b border-[#D8C4A8] pb-4">
                <h2 className="font-serif text-2xl font-normal text-[#1B1C1A]">
                  Order Summary
                </h2>
                {order.invoiceNumber ? (
                  <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#5A1428]">
                    Invoice {order.invoiceNumber}
                  </span>
                ) : null}
              </div>

              <ul className="divide-y divide-[#D8C4A8]">
                {order.items.map((item, idx) => (
                  <li key={`${item.product}-${idx}`} className="flex gap-4 py-5">
                    <Link
                      href={`/products/${encodeURIComponent(item.slug)}`}
                      className="relative h-24 w-20 shrink-0 overflow-hidden border border-[#D8C4A8]/70 bg-[#E8E2DA]"
                    >
                      {item.image ? (
                        <Image
                          src={item.image}
                          alt={item.name}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      ) : null}
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <Link
                          href={`/products/${encodeURIComponent(item.slug)}`}
                          className="font-serif text-lg leading-snug text-[#1B1C1A] transition-colors hover:text-[#3D0014]"
                        >
                          {item.name}
                        </Link>
                        <p className="mt-1 text-xs text-[#615E58]">
                          {[
                            item.color,
                            item.size ? `Size ${item.size}` : null,
                            `Qty ${item.quantity}`,
                            `${formatPrice(item.unitPrice)} each`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <p className="mt-2 font-serif text-base font-medium text-[#1B1C1A]">
                        {formatPrice(item.lineTotal)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              <dl className="mt-2 space-y-2.5 border-t border-[#D8C4A8] pt-5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#615E58]">Subtotal</dt>
                  <dd className="font-medium text-[#1B1C1A]">
                    {formatPrice(order.subtotal)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#615E58]">Shipping</dt>
                  <dd className="font-medium text-[#1B1C1A]">
                    {order.shippingCharge === 0
                      ? "₹0 (Complimentary)"
                      : formatPrice(order.shippingCharge)}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-[#D8C4A8] pt-3">
                  <dt className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#615E58]">
                    Final Total
                  </dt>
                  <dd className="font-serif text-2xl text-[#3D0014]">
                    {formatPrice(order.total)}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          {/* Right: Delivery Address & Actions */}
          <aside className="space-y-6 lg:col-span-5">
            <div className="border border-[#D8C4A8] bg-[#E8E2DA]/55 p-6 sm:p-7">
              <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#5A1428]">
                Destination
              </p>
              <h2 className="mt-1.5 font-serif text-2xl font-normal text-[#1B1C1A]">
                Delivery Address
              </h2>
              <address className="mt-4 space-y-1 text-sm not-italic leading-relaxed text-[#615E58]">
                <p className="font-medium text-[#1B1C1A]">
                  {order.shippingAddress.fullName}
                </p>
                <p>{order.shippingAddress.houseApartment}</p>
                <p>{order.shippingAddress.streetArea}</p>
                <p>
                  {order.shippingAddress.city}, {order.shippingAddress.state} —{" "}
                  {order.shippingAddress.pinCode}
                </p>
                <p className="pt-2 text-xs text-[#1B1C1A]">
                  Phone: {order.shippingAddress.phone}
                </p>
                <p className="text-xs text-[#1B1C1A]">
                  Email: {order.shippingAddress.email}
                </p>
              </address>

              {order.estimatedDelivery ? (
                <div className="mt-5 border-t border-[#D8C4A8] pt-4 text-xs text-[#615E58]">
                  Estimated delivery:{" "}
                  <span className="font-medium text-[#1B1C1A]">
                    {order.estimatedDelivery}
                  </span>
                </div>
              ) : null}
            </div>

            {downloadError ? (
              <div
                role="alert"
                className="border border-[#3D0014]/35 bg-[#E8E2DA] px-4 py-3 text-xs text-[#3D0014]"
              >
                {downloadError}
              </div>
            ) : null}

            <div className="space-y-3">
              {canDownloadInvoice ? (
                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={() => void handleDownloadInvoice(order)}
                  className="w-full rounded-md bg-[#3D0014] px-6 py-4 text-[11px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-[#5A1428] disabled:opacity-50"
                >
                  {isDownloading ? "Preparing PDF..." : "Download Invoice PDF"}
                </button>
              ) : null}

              <Link
                href="/orders"
                className="block w-full rounded-md border border-[#3D0014] bg-transparent px-6 py-3.5 text-center text-[11px] font-medium uppercase tracking-[0.22em] text-[#3D0014] transition-colors hover:bg-[#3D0014] hover:text-white"
              >
                View My Orders
              </Link>

              <Link
                href="/products"
                className="block w-full rounded-md border border-[#D8C4A8] bg-[#FBF9F6] px-6 py-3.5 text-center text-[11px] font-medium uppercase tracking-[0.22em] text-[#1B1C1A] transition-colors hover:border-[#3D0014] hover:text-[#3D0014]"
              >
                Continue Shopping
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
