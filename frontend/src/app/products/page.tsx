import type { Metadata } from "next";
import { Suspense } from "react";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { ProductListingClient } from "@/components/products/ProductListingClient";

export const metadata: Metadata = {
  title: "Collection — ATELIER",
  description:
    "Explore the ATELIER collection across Clothing, Watches, Footwear, Home & Living, Beauty Products, and Bags.",
};

function ListingFallback() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10 lg:py-16">
      <div className="h-24 w-64 animate-pulse bg-surface" />
      <div className="mt-12 grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="aspect-[4/5] w-full animate-pulse bg-surface" />
        ))}
      </div>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Suspense fallback={<ListingFallback />}>
          <ProductListingClient />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
