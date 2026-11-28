import type { Metadata } from "next";
import { Suspense } from "react";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { OrderConfirmationClient } from "@/components/orders/OrderConfirmationClient";

export const metadata: Metadata = {
  title: "Order Confirmation — ATELIER",
  description: "ATELIER order confirmation and delivery details.",
};

export default function OrderConfirmationPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-4xl px-6 py-16">
              <div className="h-64 w-full animate-pulse bg-surface" />
            </div>
          }
        >
          <OrderConfirmationClient />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
