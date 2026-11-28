import type { Metadata } from "next";
import { Suspense } from "react";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { ProductDetailClient } from "@/components/products/ProductDetailClient";

export const metadata: Metadata = {
  title: "Product Details — ATELIER",
  description: "Explore craftsmanship, specifications, and imagery at ATELIER.",
};

function ProductDetailFallback() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10 lg:py-16">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="aspect-[4/5] w-full animate-pulse bg-surface lg:col-span-7" />
        <div className="space-y-4 lg:col-span-5">
          <div className="h-8 w-3/4 animate-pulse bg-surface" />
          <div className="h-6 w-32 animate-pulse bg-surface" />
          <div className="h-28 w-full animate-pulse bg-surface" />
        </div>
      </div>
    </div>
  );
}

export default function ProductDetailPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Suspense fallback={<ProductDetailFallback />}>
          <ProductDetailClient />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
