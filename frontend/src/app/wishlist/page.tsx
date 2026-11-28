import type { Metadata } from "next";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { WishlistClient } from "@/components/wishlist/WishlistClient";

export const metadata: Metadata = {
  title: "Wishlist — ATELIER",
  description: "Your saved ATELIER pieces.",
};

export default function WishlistPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <WishlistClient />
      </main>
      <Footer />
    </div>
  );
}
