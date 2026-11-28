import type { Metadata } from "next";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { MyOrdersClient } from "@/components/orders/MyOrdersClient";

export const metadata: Metadata = {
  title: "My Orders — ATELIER",
  description: "View your ATELIER order history and download PDF invoices.",
};

export default function MyOrdersPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <MyOrdersClient />
      </main>
      <Footer />
    </div>
  );
}
