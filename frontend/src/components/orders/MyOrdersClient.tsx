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
import type { Order, PaymentMethod } from "@/types/order";

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  upi: "UPI",
  credit_card: "Credit Card",
  debit_card: "Debit Card",
  netbanking: "Net Banking",
  cod: "Cash on Delivery",
};

const ELIGIBLE_INVOICE_STATUSES = new Set([
  "confirmed",
  "processing",
  "shipped",
  "delivered",
]);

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
      <div className="mx-auto max-w-5xl px-6 py-24 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
          Redirecting to Sign In...
        </p>
      </div>
    );
  }

  if (!isCustomer) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-20 text-center">
        <h1 className="font-serif text-3xl text-foreground">
          Customer Account Required
        </h1>
        <p className="mt-3 text-sm text-muted-brown">
          Order history is available for signed-in customer accounts.
        </p>
        <Link
          href="/login?redirect=/orders"
          className="mt-8 inline-block bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background"
        >
          Customer Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-12 lg:px-10 lg:py-16">
      <div className="border-b border-hairline pb-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
          Client Archive
        </p>
        <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-foreground sm:text-5xl">
          My Orders
        </h1>
      </div>

      {downloadError ? (
        <div
          role="alert"
          className="mt-6 border border-foreground/30 bg-surface px-4 py-3 text-xs text-foreground"
        >
          {downloadError}
        </div>
      ) : null}

      <div className="mt-10">
        {!state.loaded ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="h-36 w-full animate-pulse bg-surface" />
            ))}
          </div>
        ) : state.error ? (
          <div className="border border-hairline bg-surface px-6 py-16 text-center">
            <p className="text-sm text-muted-brown">{state.error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="mt-6 bg-foreground px-6 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-background"
            >
              Try Again
            </button>
          </div>
        ) : state.orders.length === 0 ? (
          <div className="border border-hairline bg-surface px-6 py-20 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
              No Orders Yet
            </p>
            <h2 className="mt-3 font-serif text-3xl font-normal text-foreground">
              You Haven&apos;t Placed Any Orders
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted-brown">
              Once you place an order, your order details and downloadable PDF
              invoices will appear here.
            </p>
            <Link
              href="/products"
              className="mt-8 inline-block bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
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

              return (
                <article
                  key={order._id}
                  className="border border-hairline bg-surface/35 p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
                    <div className="grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-4">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.18em] text-warm-taupe">
                          Order Reference
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-foreground">
                          {order.orderNumber}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.18em] text-warm-taupe">
                          Date Placed
                        </p>
                        <p className="mt-0.5 text-xs text-foreground">
                          {new Date(order.createdAt).toLocaleDateString(
                            "en-IN",
                            {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            },
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.18em] text-warm-taupe">
                          Payment
                        </p>
                        <p className="mt-0.5 text-xs text-foreground">
                          {PAYMENT_METHOD_LABELS[order.paymentMethod]} ·{" "}
                          <span className="uppercase">
                            {order.paymentStatus}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.18em] text-warm-taupe">
                          Total
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-foreground">
                          {formatPrice(order.total)}
                        </p>
                      </div>
                    </div>

                    <span className="border border-hairline bg-background px-3 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-foreground">
                      {order.orderStatus.replace("_", " ")}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-3 overflow-x-auto">
                      {order.items.slice(0, 3).map((item, idx) => (
                        <div
                          key={`${item.product}-${idx}`}
                          className="relative h-16 w-12 shrink-0 overflow-hidden bg-surface"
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
                        </div>
                      ))}
                      <div className="min-w-0">
                        <p className="truncate font-serif text-lg text-foreground">
                          {order.items[0]?.name ?? "ATELIER Order"}
                          {order.items.length > 1
                            ? ` + ${order.items.length - 1} more`
                            : ""}
                        </p>
                        {order.invoiceNumber ? (
                          <p className="text-xs text-muted-brown">
                            Invoice: {order.invoiceNumber}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {canDownloadInvoice ? (
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() => handleDownloadInvoice(order)}
                          className="border border-foreground bg-transparent px-4 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-foreground transition-colors hover:bg-foreground hover:text-background disabled:opacity-50"
                        >
                          {isDownloading ? "Preparing PDF..." : "Download Invoice"}
                        </button>
                      ) : null}
                      <Link
                        href={`/orders/${encodeURIComponent(order._id)}`}
                        className="bg-foreground px-4 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-background transition-colors hover:bg-muted-brown"
                      >
                        View Order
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
  );
}
