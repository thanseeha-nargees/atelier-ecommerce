"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchProducts } from "@/lib/api/products";
import { formatPrice } from "@/lib/format";
import { PRODUCT_CATEGORIES, type Product } from "@/types/product";
import { AdminShell } from "./AdminShell";

interface DashboardState {
  loaded: boolean;
  totalProducts: number;
  recentProducts: Product[];
  error: string | null;
}

export function AdminDashboardClient() {
  const [reloadTick, setReloadTick] = useState(0);
  const [state, setState] = useState<DashboardState>({
    loaded: false,
    totalProducts: 0,
    recentProducts: [],
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    fetchProducts({ sort: "newest", page: 1, limit: 5 }, controller.signal)
      .then((res) => {
        setState({
          loaded: true,
          totalProducts: res.pagination.total,
          recentProducts: res.data,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState({
          loaded: true,
          totalProducts: 0,
          recentProducts: [],
          error:
            err instanceof Error
              ? err.message
              : "Unable to load catalog summary.",
        });
      });

    return () => controller.abort();
  }, [reloadTick]);

  return (
    <AdminShell
      title="Dashboard"
      subtitle="Overview of the ATELIER catalog and house departments."
    >
      {/* Real Catalog Metrics */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <div className="border border-hairline bg-surface/50 p-7">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
            Published Products
          </p>
          {state.loaded ? (
            state.error ? (
              <p className="mt-4 text-sm text-muted-brown">Unavailable</p>
            ) : (
              <p className="mt-3 font-serif text-4xl font-normal text-foreground">
                {state.totalProducts}
              </p>
            )
          ) : (
            <div className="mt-4 h-9 w-16 animate-pulse bg-surface-elevated" />
          )}
          <p className="mt-2 text-xs text-muted-brown">
            Live count from the ATELIER catalog API
          </p>
        </div>

        <div className="border border-hairline bg-surface/50 p-7">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
            Departments
          </p>
          <p className="mt-3 font-serif text-4xl font-normal text-foreground">
            {PRODUCT_CATEGORIES.length}
          </p>
          <p className="mt-2 text-xs text-muted-brown">
            Clothing, Watches, Footwear, Home & Living, Beauty Products, Bags
          </p>
        </div>

        <div className="flex flex-col justify-between border border-hairline bg-surface/50 p-7">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
              Quick Actions
            </p>
            <p className="mt-2 text-sm text-muted-brown">
              Publish new pieces or manage existing inventory.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/admin/products/new"
              className="rounded-md bg-foreground px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.2em] text-background transition-colors hover:bg-muted-brown"
            >
              Add Product
            </Link>
            <Link
              href="/admin/products"
              className="rounded-md border border-hairline px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.2em] text-foreground transition-colors hover:border-foreground"
            >
              Manage Products
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Products from Backend */}
      <section className="mt-10 border border-hairline bg-surface/30">
        <div className="flex items-center justify-between border-b border-hairline px-6 py-5">
          <div>
            <h2 className="font-serif text-2xl font-normal text-foreground">
              Recent Catalog Releases
            </h2>
            <p className="mt-0.5 text-xs text-muted-brown">
              Latest active products stored in MongoDB
            </p>
          </div>
          <Link
            href="/admin/products"
            className="text-[11px] font-medium uppercase tracking-[0.2em] text-foreground underline decoration-hairline underline-offset-4 hover:text-muted-brown"
          >
            View All →
          </Link>
        </div>

        {!state.loaded ? (
          <div className="space-y-4 p-6">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="h-14 w-full animate-pulse bg-surface" />
            ))}
          </div>
        ) : state.error ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-muted-brown">{state.error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="mt-4 rounded-md border border-foreground px-5 py-2 text-[11px] font-medium uppercase tracking-[0.2em] text-foreground hover:bg-foreground hover:text-background"
            >
              Retry
            </button>
          </div>
        ) : state.recentProducts.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-serif text-2xl text-foreground">
              No Products Created Yet
            </p>
            <p className="mt-2 text-sm text-muted-brown">
              Create your first ATELIER product to populate the storefront.
            </p>
            <Link
              href="/admin/products/new"
              className="mt-6 inline-block rounded-md bg-foreground px-6 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
            >
              Add First Product
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-hairline">
            {state.recentProducts.map((product) => {
              const thumb = product.images[0]?.secure_url;
              return (
                <li
                  key={product._id}
                  className="flex items-center justify-between gap-4 px-6 py-4"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="relative h-14 w-11 shrink-0 overflow-hidden bg-surface">
                      {thumb ? (
                        <Image
                          src={thumb}
                          alt={product.name}
                          fill
                          sizes="44px"
                          className="object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-serif text-lg text-foreground">
                        {product.name}
                      </p>
                      <p className="text-[11px] uppercase tracking-[0.16em] text-warm-taupe">
                        {product.category} · Stock: {product.stock}
                      </p>
                    </div>
                  </div>
                  <div className="text-right text-sm font-medium text-foreground">
                    {formatPrice(product.discountPrice ?? product.price)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </AdminShell>
  );
}
