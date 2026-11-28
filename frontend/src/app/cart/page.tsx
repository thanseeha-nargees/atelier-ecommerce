import type { Metadata } from "next";
import { CartClient } from "@/components/cart/CartClient";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";

export const metadata: Metadata = {
  title: "Shopping Bag — ATELIER",
  description: "Review your selected ATELIER pieces.",
};

export default function CartPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <CartClient />
      </main>
      <Footer />
    </div>
  );
}
