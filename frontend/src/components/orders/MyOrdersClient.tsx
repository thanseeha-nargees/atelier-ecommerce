"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { downloadOrderInvoicePdf, fetchMyOrders } from "@/lib/api/orders";
import {
  getAuthSessionSnapshot,
  getCustomerSession,
  getServerAuthSessionSnapshot,
  subscribeToAuthChange,
} from "@/lib/auth/storage";
import { formatPrice } from "@/lib/format";
import type { AuthUser } from "@/types/auth";
import type { Order, OrderStatus, PaymentMethod } from "@/types/order";

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  upi: "UPI",
  credit_card: "Credit Card",
  debit_card: "Debit Card",
  netbanking: "Net Banking",
  cod: "Cash on Delivery",
};

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Pending Payment",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const ELIGIBLE_INVOICE_STATUSES = new Set([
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
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function MyOrdersClient() {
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
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const [state, setState] = useState<{
    loaded: boolean;
    orders: Order[];
    error: string | null;
  }>({ loaded: false, orders: [], error: null });

  useEffect(() => {
    if (!sessionSnapshot) {
      router.replace("/login?redirect=/orders");
    }
  }, [sessionSnapshot, router]);

  useEffect(() => {
    const session = getCustomerSession();
    if (!session) return;

    const controller = new AbortController();
    fetchMyOrders(session.token, controller.signal)
      .then((orders) => {
        setState({ loaded: true, orders, error: null });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState({
          loaded: true,
          orders: [],
          error:
            err instanceof Error ? err.message : "Unable to load your orders.",
        });
      });

    return () => controller.abort();
  }, [isCustomer, reloadTick]);

  async function handleDownloadInvoice(order: Order) {
    const session = getCustomerSession();
    if (!session) return;

    setDownloadingId(order._id);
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
      setDownloadingId(null);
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

  if (!isCustomer) {
    return (
      <div className="bg-[#FBF9F6] px-6 py-20 text-center">
        <div className="mx-auto max-w-xl border border-[#D8C4A8] bg-[#E8E2DA]/45 px-6 py-14">
          <h1 className="font-serif text-3xl text-[#1B1C1A]">
            Customer Account Required
          </h1>
          <p className="mt-3 text-sm text-[#615E58]">
            Order history is available for signed-in customer accounts.
          </p>
          <Link
            href="/login?redirect=/orders"
            className="mt-8 inline-block rounded-md bg-[#3D0014] px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-[#5A1428]"
          >
            Customer Sign In
          </Link>
        </div>
      </div>
    );
  }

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
          <span className="text-[#3D0014]">My Orders</span>
        </nav>

        {/* Page Heading */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#D8C4A8] pb-7 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-[#5A1428]">
              Client Archive
            </p>
            <h1 className="mt-2.5 font-serif text-4xl font-normal tracking-tight text-[#1B1C1A] sm:text-5xl">
              My Orders
            </h1>
          </div>
          {state.loaded && !state.error ? (
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#615E58]">
              {state.orders.length}{" "}
              {state.orders.length === 1 ? "Order" : "Orders"}
            </p>
          ) : null}
        </div>

        {downloadError ? (
          <div
            role="alert"
            className="mt-6 border border-[#3D0014]/35 bg-[#E8E2DA] px-4 py-3 text-xs text-[#3D0014]"
          >
            {downloadError}
          </div>
        ) : null}

        <div className="mt-10">
          {!state.loaded ? (
            <div className="space-y-5">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-40 w-full animate-pulse bg-[#E8E2DA]"
                />
              ))}
            </div>
          ) : state.error ? (
            <div className="border border-[#D8C4A8] bg-[#E8E2DA]/45 px-6 py-16 text-center">
              <p className="text-sm text-[#615E58]">{state.error}</p>
              <button
                type="button"
                onClick={() => setReloadTick((t) => t + 1)}
                className="mt-6 rounded-md bg-[#3D0014] px-7 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-white transition-colors hover:bg-[#5A1428]"
              >
                Try Again
              </button>
            </div>
          ) : state.orders.length === 0 ? (
            <div className="border border-[#D8C4A8] bg-[#E8E2DA]/45 px-6 py-20 text-center">
              <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#5A1428]">
                No Orders Yet
              </p>
              <h2 className="mt-3 font-serif text-3xl font-normal text-[#1B1C1A]">
                You Haven&apos;t Placed Any Orders
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[#615E58]">
                Once you place an order, your order history and downloadable PDF
                invoices will appear here.
              </p>
              <Link
                href="/products"
                className="mt-8 inline-block rounded-md bg-[#3D0014] px-8 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-[#5A1428]"
              >
                Explore Collection
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              {state.orders.map((order) => {
                const canDownloadInvoice = ELIGIBLE_INVOICE_STATUSES.has(
                  order.orderStatus,
                );
                const isDownloading = downloadingId === order._id;
                const totalQty = order.items.reduce(
                  (sum, item) => sum + item.quantity,
                  0,
                );

                return (
                  <article
                    key={order._id}
                    className="border border-[#D8C4A8] bg-[#FFFFFF]/70 p-5 sm:p-7"
                  >
                    {/* Top Order Metadata */}
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D8C4A8] pb-4">
                      <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 lg:gap-x-10">
                        <div>
                          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#615E58]">
                            Order Number
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-[#1B1C1A]">
                            {order.orderNumber}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#615E58]">
                            Order Date
                          </p>
                          <p className="mt-0.5 text-xs text-[#1B1C1A]">
                            {formatOrderDate(order.createdAt)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#615E58]">
                            Payment
                          </p>
                          <p className="mt-0.5 text-xs text-[#1B1C1A]">
                            {PAYMENT_METHOD_LABELS[order.paymentMethod]} ·{" "}
                            <span className="font-medium uppercase text-[#3D0014]">
                              {order.paymentStatus}
                            </span>
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#615E58]">
                            Total ({totalQty} {totalQty === 1 ? "item" : "items"})
                          </p>
                          <p className="mt-0.5 font-serif text-base font-medium text-[#3D0014]">
                            {formatPrice(order.total)}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 border px-3 py-1 text-[10px] font-medium uppercase tracking-[0.18em] ${
                          order.orderStatus === "cancelled"
                            ? "border-[#D8C4A8] bg-[#E8E2DA] text-[#615E58]"
                            : order.orderStatus === "pending_payment"
                              ? "border-[#D8C4A8] bg-[#FBF9F6] text-[#5A1428]"
                              : "border-[#3D0014] bg-[#3D0014] text-white"
                        }`}
                      >
                        {ORDER_STATUS_LABELS[order.orderStatus] ??
                          order.orderStatus}
                      </span>
                    </div>

                    {/* Purchased Products Preview & Actions */}
                    <div className="mt-5 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                      <ul className="min-w-0 flex-1 space-y-3">
                        {order.items.slice(0, 3).map((item, idx) => (
                          <li
                            key={`${item.product}-${idx}`}
                            className="flex items-center gap-3.5"
                          >
                            <Link
                              href={`/products/${encodeURIComponent(item.slug)}`}
                              className="relative h-16 w-12 shrink-0 overflow-hidden border border-[#D8C4A8]/70 bg-[#E8E2DA]"
                            >
                              {item.image ? (
                                <Image
                                  src={item.image}
                                  alt={item.name}
                                  fill
                                  sizes="48px"
                                  className="object-cover"
                                />
                              ) : null}
                            </Link>
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/products/${encodeURIComponent(item.slug)}`}
                                className="block truncate font-serif text-base text-[#1B1C1A] transition-colors hover:text-[#3D0014]"
                              >
                                {item.name}
                              </Link>
                              <p className="mt-0.5 text-xs text-[#615E58]">
                                {[
                                  item.color,
                                  item.size ? `Size ${item.size}` : null,
                                  `Qty ${item.quantity}`,
                                  formatPrice(item.lineTotal),
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                          </li>
                        ))}
                        {order.items.length > 3 ? (
                          <li className="text-xs text-[#615E58]">
                            + {order.items.length - 3} more{" "}
                            {order.items.length - 3 === 1 ? "item" : "items"}
                          </li>
                        ) : null}
                      </ul>

                      <div className="flex flex-wrap items-center gap-3 lg:shrink-0">
                        {canDownloadInvoice ? (
                          <button
                            type="button"
                            disabled={isDownloading}
                            onClick={() => void handleDownloadInvoice(order)}
                            className="rounded-md border border-[#3D0014] bg-transparent px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#3D0014] transition-colors hover:bg-[#3D0014] hover:text-white disabled:opacity-50"
                          >
                            {isDownloading
                              ? "Preparing PDF..."
                              : "Download Invoice PDF"}
                          </button>
                        ) : null}

                        <Link
                          href={`/orders/${encodeURIComponent(order._id)}`}
                          className="rounded-md bg-[#3D0014] px-5 py-2.5 text-[10px] font-medium uppercase tracking-[0.2em] text-white transition-colors hover:bg-[#5A1428]"
                        >
                          View Order Details
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
