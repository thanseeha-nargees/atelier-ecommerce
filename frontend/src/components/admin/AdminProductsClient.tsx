"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { deleteAdminProduct } from "@/lib/api/adminProducts";
import { fetchProducts } from "@/lib/api/products";
import { clearAuthSession, getAccessToken } from "@/lib/auth/storage";
import { formatPrice } from "@/lib/format";
import type { PaginationMeta, Product } from "@/types/product";
import { AdminShell } from "./AdminShell";
import { EditProductModal } from "./EditProductModal";

interface ListState {
  key: string;
  products: Product[];
  pagination: PaginationMeta;
  error: string | null;
}

export function AdminProductsClient() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const requestKey = `${debouncedSearch}|${page}|${reloadTick}`;

  const [listState, setListState] = useState<ListState>({
    key: "",
    products: [],
    pagination: { total: 0, page: 1, limit: 12, totalPages: 1 },
    error: null,
  });

  const loading = listState.key !== requestKey;

  useEffect(() => {
    const controller = new AbortController();

    fetchProducts(
      {
        search: debouncedSearch || undefined,
        sort: "newest",
        page,
        limit: 12,
      },
      controller.signal,
    )
      .then((res) => {
        setListState({
          key: requestKey,
          products: res.data,
          pagination: res.pagination,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setListState((prev) => ({
          ...prev,
          key: requestKey,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load products.",
        }));
      });

    return () => controller.abort();
  }, [requestKey, debouncedSearch, page]);

  async function handleDelete(product: Product) {
    const confirmed = window.confirm(
      `Delete "${product.name}"? This will also remove its images from Cloudinary.`,
    );
    if (!confirmed) return;

    const token = getAccessToken();
    if (!token) {
      clearAuthSession();
      setActionError("Your admin session has expired. Please sign in again.");
      return;
    }

    setDeletingId(product._id);
    setActionError(null);
    setActionMessage(null);

    try {
      await deleteAdminProduct(product._id, token);
      setActionMessage(`"${product.name}" has been deleted.`);
      setReloadTick((t) => t + 1);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete product.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <AdminShell
      title="Products"
      subtitle="Manage ATELIER catalog items, stock, and imagery."
    >
      {/* Toolbar */}
      <div className="flex flex-col gap-4 border-b border-hairline pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-sm">
          <label htmlFor="admin-product-search" className="sr-only">
            Search products
          </label>
          <input
            id="admin-product-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search products by name..."
            className="w-full border border-hairline bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-warm-taupe focus:border-foreground focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-4">
          {!loading && !listState.error ? (
            <span className="text-xs uppercase tracking-[0.18em] text-muted-brown">
              {listState.pagination.total}{" "}
              {listState.pagination.total === 1 ? "product" : "products"}
            </span>
          ) : null}
          <Link
            href="/admin/products/new"
            className="rounded-md bg-foreground px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.2em] text-background transition-colors hover:bg-muted-brown"
          >
            + Add Product
          </Link>
        </div>
      </div>

      {actionMessage ? (
        <div className="mt-6 border border-hairline bg-surface px-4 py-3 text-xs text-foreground">
          {actionMessage}
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="mt-6 border border-foreground/30 bg-surface px-4 py-3 text-xs text-foreground"
        >
          {actionError}
        </div>
      ) : null}

      {/* Content */}
      <div className="mt-6">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-16 w-full animate-pulse bg-surface" />
            ))}
          </div>
        ) : listState.error ? (
          <div className="border border-hairline bg-surface px-6 py-14 text-center">
            <p className="text-sm text-muted-brown">{listState.error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="mt-5 rounded-md bg-foreground px-6 py-2.5 text-[11px] font-medium uppercase tracking-[0.2em] text-background"
            >
              Retry
            </button>
          </div>
        ) : listState.products.length === 0 ? (
          <div className="border border-hairline bg-surface px-6 py-16 text-center">
            <h2 className="font-serif text-2xl text-foreground">
              {debouncedSearch
                ? "No Matching Products Found"
                : "No Products Published Yet"}
            </h2>
            <p className="mt-2 text-sm text-muted-brown">
              {debouncedSearch
                ? "Try another search term or clear your search."
                : "Add your first product to begin building the ATELIER catalog."}
            </p>
            {!debouncedSearch ? (
              <Link
                href="/admin/products/new"
                className="mt-6 inline-block rounded-md bg-foreground px-6 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background"
              >
                Add Product
              </Link>
            ) : null}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto border border-hairline">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-hairline bg-surface/60 text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                    <th className="px-4 py-3.5">Product</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Price</th>
                    <th className="px-4 py-3.5">Stock</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {listState.products.map((product) => {
                    const thumb = product.images[0]?.secure_url;
                    const isDeleting = deletingId === product._id;
                    return (
                      <tr key={product._id} className="hover:bg-surface/30">
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-3.5">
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
                              <p className="font-serif text-lg text-foreground">
                                {product.name}
                              </p>
                              <p className="text-xs text-warm-taupe">
                                {product.brand ? `${product.brand} · ` : ""}
                                /{product.slug}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-xs uppercase tracking-[0.14em] text-muted-brown">
                          {product.category}
                        </td>
                        <td className="px-4 py-4">
                          {product.discountPrice !== undefined &&
                          product.discountPrice < product.price ? (
                            <div className="flex flex-col">
                              <span className="font-medium text-foreground">
                                {formatPrice(product.discountPrice)}
                              </span>
                              <span className="text-xs text-warm-taupe line-through">
                                {formatPrice(product.price)}
                              </span>
                            </div>
                          ) : (
                            <span className="font-medium text-foreground">
                              {formatPrice(product.price)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-sm text-foreground">
                          {product.stock}
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-block px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] ${
                              product.isActive
                                ? "bg-foreground text-background"
                                : "border border-hairline text-warm-taupe"
                            }`}
                          >
                            {product.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setActionMessage(null);
                                setEditingProduct(product);
                              }}
                              className="rounded-md border border-hairline px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-foreground transition-colors hover:border-foreground"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDelete(product)}
                              className="rounded-md border border-hairline px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-brown transition-colors hover:border-foreground hover:text-foreground disabled:opacity-50"
                            >
                              {isDeleting ? "Deleting..." : "Delete"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {listState.pagination.totalPages > 1 ? (
              <div className="mt-8 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={listState.pagination.page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-md border border-hairline px-4 py-2 text-[11px] uppercase tracking-[0.18em] disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="px-3 text-xs text-muted-brown">
                  Page {listState.pagination.page} of{" "}
                  {listState.pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={
                    listState.pagination.page >= listState.pagination.totalPages
                  }
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-md border border-hairline px-4 py-2 text-[11px] uppercase tracking-[0.18em] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>

      {editingProduct ? (
        <EditProductModal
          product={editingProduct}
          onClose={() => setEditingProduct(null)}
          onUpdated={(updated) => {
            setEditingProduct(null);
            setActionMessage(`"${updated.name}" has been updated.`);
            setReloadTick((t) => t + 1);
          }}
        />
      ) : null}
    </AdminShell>
  );
}
