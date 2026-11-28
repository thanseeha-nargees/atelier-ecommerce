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
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-10 lg:py-12">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-6">
          <div className="mx-auto aspect-[4/5] w-full max-w-[480px] animate-pulse bg-surface lg:mx-0 lg:max-w-[490px]" />
        </div>
        <div className="space-y-4 lg:col-span-6 lg:max-w-[460px]">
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
