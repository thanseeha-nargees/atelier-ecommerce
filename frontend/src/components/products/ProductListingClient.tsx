"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { fetchProducts } from "@/lib/api/products";
import {
  PRODUCT_CATEGORIES,
  type PaginationMeta,
  type Product,
  type ProductCategory,
  type ProductSortOption,
} from "@/types/product";
import { ProductCard } from "./ProductCard";

const PAGE_SIZE = 12;

const SORT_OPTIONS: ReadonlyArray<{ value: ProductSortOption; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
];

function isValidCategory(value: string | null): value is ProductCategory {
  return value !== null && (PRODUCT_CATEGORIES as readonly string[]).includes(value);
}

function isValidSort(value: string | null): value is ProductSortOption {
  return value === "newest" || value === "price_asc" || value === "price_desc";
}

interface FetchState {
  key: string;
  products: Product[];
  pagination: PaginationMeta;
  error: string | null;
}

export function ProductListingClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlSearch = searchParams.get("search") ?? "";
  const rawCategory = searchParams.get("category");
  const urlCategory = isValidCategory(rawCategory) ? rawCategory : undefined;
  const rawSort = searchParams.get("sort");
  const urlSort: ProductSortOption = isValidSort(rawSort) ? rawSort : "newest";
  const rawPage = Number(searchParams.get("page") ?? "1");
  const urlPage = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [reloadTick, setReloadTick] = useState(0);

  const requestKey = `${urlSearch}|${urlCategory ?? ""}|${urlSort}|${urlPage}|${reloadTick}`;

  const [fetchState, setFetchState] = useState<FetchState>({
    key: "",
    products: [],
    pagination: {
      total: 0,
      page: urlPage,
      limit: PAGE_SIZE,
      totalPages: 1,
    },
    error: null,
  });

  const loading = fetchState.key !== requestKey;

  const updateQueryParams = useCallback(
    (updates: {
      search?: string;
      category?: ProductCategory | null;
      sort?: ProductSortOption;
      page?: number;
    }) => {
      const next = new URLSearchParams(searchParams.toString());

      if (updates.search !== undefined) {
        const trimmed = updates.search.trim();
        if (trimmed) {
          next.set("search", trimmed);
        } else {
          next.delete("search");
        }
      }

      if (updates.category !== undefined) {
        if (updates.category) {
          next.set("category", updates.category);
        } else {
          next.delete("category");
        }
      }

      if (updates.sort !== undefined) {
        if (updates.sort === "newest") {
          next.delete("sort");
        } else {
          next.set("sort", updates.sort);
        }
      }

      if (updates.page !== undefined) {
        if (updates.page <= 1) {
          next.delete("page");
        } else {
          next.set("page", String(updates.page));
        }
      }

      const queryString = next.toString();
      router.replace(queryString ? `/products?${queryString}` : "/products", {
        scroll: false,
      });
    },
    [router, searchParams],
  );

  // Debounce search input before updating URL query string
  useEffect(() => {
    const trimmedInput = searchInput.trim();
    if (trimmedInput === urlSearch.trim()) return;

    const timer = setTimeout(() => {
      updateQueryParams({ search: trimmedInput, page: 1 });
    }, 350);

    return () => clearTimeout(timer);
  }, [searchInput, urlSearch, updateQueryParams]);

  // Fetch products whenever URL query parameters or retry counter change
  useEffect(() => {
    const controller = new AbortController();

    fetchProducts(
      {
        search: urlSearch || undefined,
        category: urlCategory,
        sort: urlSort,
        page: urlPage,
        limit: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((response) => {
        setFetchState({
          key: requestKey,
          products: response.data,
          pagination: response.pagination,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setFetchState((prev) => ({
          ...prev,
          key: requestKey,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load products right now.",
        }));
      });

    return () => controller.abort();
  }, [requestKey, urlSearch, urlCategory, urlSort, urlPage]);

  const hasActiveFilters = Boolean(urlSearch || urlCategory || urlSort !== "newest");
  const { products, pagination, error } = fetchState;

  function handleClearFilters() {
    setSearchInput("");
    router.replace("/products", { scroll: false });
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10 lg:py-16">
      {/* Page Heading */}
      <div className="border-b border-hairline pb-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
          The Collection
        </p>
        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <h1 className="font-serif text-4xl font-normal tracking-tight text-foreground sm:text-5xl">
            {urlCategory ?? "All Pieces"}
          </h1>
          {!loading && !error ? (
            <p className="text-xs uppercase tracking-[0.18em] text-muted-brown">
              {pagination.total} {pagination.total === 1 ? "item" : "items"}
            </p>
          ) : null}
        </div>
      </div>

      {/* Category Filter Navigation */}
      <div className="mt-8 flex flex-wrap items-center gap-2.5 border-b border-hairline pb-6">
        <button
          type="button"
          onClick={() => updateQueryParams({ category: null, page: 1 })}
          className={`px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors ${
            !urlCategory
              ? "bg-foreground text-background"
              : "border border-hairline bg-transparent text-muted-brown hover:border-foreground hover:text-foreground"
          }`}
        >
          All
        </button>

        {PRODUCT_CATEGORIES.map((category) => {
          const active = urlCategory === category;
          return (
            <button
              key={category}
              type="button"
              onClick={() => updateQueryParams({ category, page: 1 })}
              className={`px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors ${
                active
                  ? "bg-foreground text-background"
                  : "border border-hairline bg-transparent text-muted-brown hover:border-foreground hover:text-foreground"
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* Search & Sort Controls */}
      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <label htmlFor="product-search" className="sr-only">
            Search products by name
          </label>
          <input
            id="product-search"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by product name..."
            className="w-full border border-hairline bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-warm-taupe focus:border-foreground focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <label
            htmlFor="product-sort"
            className="text-[11px] font-medium uppercase tracking-[0.18em] text-warm-taupe"
          >
            Sort
          </label>
          <select
            id="product-sort"
            value={urlSort}
            onChange={(event) =>
              updateQueryParams({
                sort: event.target.value as ProductSortOption,
                page: 1,
              })
            }
            className="border border-hairline bg-background px-4 py-2.5 text-xs uppercase tracking-[0.14em] text-foreground focus:border-foreground focus:outline-none"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Content Area */}
      <div className="mt-12">
        {loading ? (
          <div
            aria-label="Loading products"
            className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4"
          >
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="flex flex-col">
                <div className="aspect-[4/5] w-full animate-pulse bg-surface" />
                <div className="mt-4 h-3 w-24 animate-pulse bg-surface" />
                <div className="mt-2.5 h-5 w-3/4 animate-pulse bg-surface" />
                <div className="mt-2 h-4 w-20 animate-pulse bg-surface" />
                <div className="mt-4 h-10 w-full animate-pulse bg-surface" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="border border-hairline bg-surface px-6 py-16 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
              Connection Notice
            </p>
            <h2 className="mt-3 font-serif text-2xl font-normal text-foreground">
              Unable to Load the Collection
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-brown">
              {error}
            </p>
            <button
              type="button"
              onClick={() => setReloadTick((tick) => tick + 1)}
              className="mt-8 bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
            >
              Try Again
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="border border-hairline bg-surface px-6 py-20 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
              Archive Empty
            </p>
            <h2 className="mt-3 font-serif text-3xl font-normal text-foreground">
              {hasActiveFilters
                ? "No Pieces Match Your Selection"
                : "No Products Published Yet"}
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted-brown">
              {hasActiveFilters
                ? "Refine your search term or clear the active category filter to view all available pieces."
                : "Our curated pieces will appear here as soon as they are added to the ATELIER catalog."}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-8 border border-foreground bg-transparent px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-foreground transition-colors hover:bg-foreground hover:text-background"
              >
                Clear Filters
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
              {products.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 ? (
              <nav
                aria-label="Pagination"
                className="mt-16 flex items-center justify-center gap-2 border-t border-hairline pt-10"
              >
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() =>
                    updateQueryParams({ page: pagination.page - 1 })
                  }
                  className="border border-hairline px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] text-foreground transition-colors hover:border-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>

                {Array.from({ length: pagination.totalPages }).map((_, idx) => {
                  const pageNum = idx + 1;
                  const isCurrent = pageNum === pagination.page;
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={() => updateQueryParams({ page: pageNum })}
                      className={`h-9 w-9 text-xs transition-colors ${
                        isCurrent
                          ? "bg-foreground text-background"
                          : "border border-hairline text-muted-brown hover:border-foreground hover:text-foreground"
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() =>
                    updateQueryParams({ page: pagination.page + 1 })
                  }
                  className="border border-hairline px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] text-foreground transition-colors hover:border-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </nav>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
