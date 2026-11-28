import Link from "next/link";
import { ATELIER_CATEGORIES } from "@/lib/categories";

export function Footer() {
  return (
    <footer className="bg-burgundy-deep py-16 text-[#FBF9F6] lg:py-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-12 border-b border-[#D8C4A8]/25 pb-14 md:grid-cols-12">
          <div className="md:col-span-4">
            <Link
              href="/"
              className="font-serif text-2xl tracking-[0.28em] text-[#FBF9F6]"
            >
              ATELIER
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-7 text-[#D8C4A8]/90">
              A curated fashion and lifestyle storefront uniting clothing,
              watches, footwear, bags, beauty products, and home living.
            </p>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#D8C4A8]">
              Departments
            </h3>
            <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3">
              {ATELIER_CATEGORIES.map((category) => (
                <li key={category.slug}>
                  <Link
                    href={`/products?category=${encodeURIComponent(category.name)}`}
                    className="text-sm text-[#FBF9F6]/80 transition-colors hover:text-[#D8C4A8]"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#D8C4A8]">
              Account
            </h3>
            <ul className="mt-5 space-y-3 text-sm text-[#FBF9F6]/80">
              <li>
                <Link href="/login" className="transition-colors hover:text-[#D8C4A8]">
                  Sign In
                </Link>
              </li>
              <li>
                <Link href="/register" className="transition-colors hover:text-[#D8C4A8]">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/orders" className="transition-colors hover:text-[#D8C4A8]">
                  My Orders
                </Link>
              </li>
              <li>
                <Link href="/wishlist" className="transition-colors hover:text-[#D8C4A8]">
                  Wishlist
                </Link>
              </li>
              <li>
                <Link href="/cart" className="transition-colors hover:text-[#D8C4A8]">
                  Shopping Bag
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#D8C4A8]">
              Explore
            </h3>
            <ul className="mt-5 space-y-3 text-sm text-[#FBF9F6]/80">
              <li>
                <Link href="/products" className="transition-colors hover:text-[#D8C4A8]">
                  All Products
                </Link>
              </li>
              <li>
                <Link href="/#categories" className="transition-colors hover:text-[#D8C4A8]">
                  Departments
                </Link>
              </li>
              <li>
                <Link href="/#featured-collection" className="transition-colors hover:text-[#D8C4A8]">
                  New Arrivals
                </Link>
              </li>
              <li>
                <Link href="/#brand-story" className="transition-colors hover:text-[#D8C4A8]">
                  About ATELIER
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 text-xs text-[#D8C4A8]/80 sm:flex-row sm:items-center">
          <p>© 2026 ATELIER. All rights reserved.</p>
          <p className="uppercase tracking-[0.2em]">Fashion · Lifestyle · Living</p>
        </div>
      </div>
    </footer>
  );
}
