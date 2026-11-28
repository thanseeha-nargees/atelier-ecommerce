import Link from "next/link";
import { ATELIER_CATEGORIES } from "@/lib/categories";

export function Footer() {
  return (
    <footer className="bg-background py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-12 border-b border-hairline pb-14 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link
              href="/"
              className="font-serif text-2xl tracking-[0.28em] text-foreground"
            >
              ATELIER
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-7 text-muted-brown">
              A modern multi-category house dedicated to enduring wardrobe
              staples, horology, leathercraft, and thoughtful objects for living.
            </p>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
              Departments
            </h3>
            <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3">
              {ATELIER_CATEGORIES.map((category) => (
                <li key={category.slug}>
                  <Link
                    href={`/products?category=${encodeURIComponent(category.name)}`}
                    className="text-sm text-muted-brown transition-colors hover:text-foreground"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
              The House
            </h3>
            <ul className="mt-5 space-y-3 text-sm text-muted-brown">
              <li>
                <Link href="/#brand-story" className="transition-colors hover:text-foreground">
                  Brand Story
                </Link>
              </li>
              <li>
                <Link href="/#featured-collection" className="transition-colors hover:text-foreground">
                  Seasonal Study
                </Link>
              </li>
              <li>
                <Link href="/#categories" className="transition-colors hover:text-foreground">
                  All Categories
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 text-xs text-warm-taupe sm:flex-row sm:items-center">
          <p>© 2026 ATELIER. All rights reserved.</p>
          <p className="uppercase tracking-[0.2em]">Crafted with Restraint</p>
        </div>
      </div>
    </footer>
  );
}
