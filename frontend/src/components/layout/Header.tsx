"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  fetchCart,
  getCachedCartCount,
  notifyCartChanged,
  subscribeToCartChange,
} from "@/lib/api/cart";
import {
  clearAuthSession,
  getAccessToken,
  getAuthSessionSnapshot,
  getServerAuthSessionSnapshot,
  subscribeToAuthChange,
} from "@/lib/auth/storage";
import { ATELIER_CATEGORIES } from "@/lib/categories";
import type { AuthUser } from "@/types/auth";

export function Header() {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const [cartTick, setCartTick] = useState(0);
  const [cartState, setCartState] = useState<{
    userId: string;
    count: number;
  }>({ userId: "", count: 0 });

  const sessionSnapshot = useSyncExternalStore(
    subscribeToAuthChange,
    getAuthSessionSnapshot,
    getServerAuthSessionSnapshot,
  );
  const user: AuthUser | null = sessionSnapshot
    ? (JSON.parse(sessionSnapshot) as AuthUser)
    : null;
  const userId = user?.id ?? "";
  const isCustomer = user?.role === "customer";

  useEffect(() => {
    return subscribeToCartChange(() => {
      const nextCached = getCachedCartCount();
      if (nextCached !== null && userId) {
        setCartState({ userId, count: nextCached });
        return;
      }
      setCartTick((tick) => tick + 1);
    });
  }, [userId]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !userId || !isCustomer) return;

    const controller = new AbortController();
    fetchCart(token, controller.signal)
      .then((cart) => {
        setCartState({ userId, count: cart.itemCount });
      })
      .catch(() => {
        // Keep previous count if request fails or is aborted
      });

    return () => controller.abort();
  }, [userId, isCustomer, cartTick]);

  const liveCartCount =
    isCustomer && userId && cartState.userId === userId ? cartState.count : 0;

  useEffect(() => {
    if (!accountMenuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountMenuOpen]);

  function handleLogout() {
    clearAuthSession();
    notifyCartChanged(0);
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    router.push("/login");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-10">
        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileMenuOpen}
          className="inline-flex items-center justify-center p-2 text-foreground transition-opacity hover:opacity-70 lg:hidden"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            {mobileMenuOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 7.5h16.5M3.75 12h16.5M3.75 16.5h16.5" />
            )}
          </svg>
        </button>

        {/* Brand Wordmark */}
        <Link
          href="/"
          className="font-serif text-2xl tracking-[0.28em] text-foreground transition-opacity hover:opacity-80 sm:text-[26px]"
        >
          ATELIER
        </Link>

        {/* Desktop Category Navigation */}
        <nav aria-label="Primary categories" className="hidden lg:flex lg:items-center lg:gap-7">
          {ATELIER_CATEGORIES.map((category) => (
            <Link
              key={category.slug}
              href={`/products?category=${encodeURIComponent(category.name)}`}
              className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown transition-colors hover:text-foreground"
            >
              {category.name}
            </Link>
          ))}
        </nav>

        {/* Utility Icons */}
        <div className="flex items-center gap-4 sm:gap-5">
          <Link
            href="/products"
            aria-label="Search collection"
            title="Search collection"
            className="p-1 text-foreground transition-colors hover:text-muted-brown"
          >
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4}>
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="m20 20-3.5-3.5" />
            </svg>
          </Link>

          <div ref={accountMenuRef} className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((open) => !open)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              aria-label={isCustomer && user ? `Account: ${user.name}` : "Account"}
              className="inline-flex items-center gap-2 p-1 text-foreground transition-colors hover:text-muted-brown"
            >
              <svg
                className="h-[18px] w-[18px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.4}
              >
                <circle cx="12" cy="8" r="4" />
                <path strokeLinecap="round" d="M4.5 20a7.5 7.5 0 0 1 15 0" />
              </svg>
              {isCustomer && user ? (
                <span className="max-w-[120px] truncate text-[11px] uppercase tracking-[0.16em]">
                  {user.name}
                </span>
              ) : (
                <span className="text-[11px] uppercase tracking-[0.16em]">
                  Sign In
                </span>
              )}
            </button>

            {accountMenuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-full z-50 mt-2 w-60 border border-hairline bg-background p-4 shadow-sm"
              >
                {isCustomer && user ? (
                  <div className="space-y-3">
                    <div className="border-b border-hairline pb-3">
                      <p className="truncate font-serif text-base text-foreground">
                        {user.name}
                      </p>
                      <p className="truncate text-xs text-muted-brown">
                        {user.email}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2">
                      <Link
                        href="/orders"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="text-xs uppercase tracking-[0.18em] text-foreground transition-colors hover:text-muted-brown"
                      >
                        My Orders
                      </Link>
                      <Link
                        href="/wishlist"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="text-xs uppercase tracking-[0.18em] text-foreground transition-colors hover:text-muted-brown"
                      >
                        Wishlist
                      </Link>
                    </div>
                    <div className="border-t border-hairline pt-3">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="w-full text-left text-xs uppercase tracking-[0.18em] text-muted-brown transition-colors hover:text-foreground"
                      >
                        Logout
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    <p className="border-b border-hairline pb-2 text-[11px] uppercase tracking-[0.18em] text-muted-brown">
                      Customer Account
                    </p>
                    <Link
                      href="/login"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="text-xs uppercase tracking-[0.18em] text-foreground transition-colors hover:text-muted-brown"
                    >
                      Sign In
                    </Link>
                    <Link
                      href="/register"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="text-xs uppercase tracking-[0.18em] text-foreground transition-colors hover:text-muted-brown"
                    >
                      Create Account
                    </Link>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          <Link
            href="/wishlist"
            aria-label="Wishlist"
            title="Wishlist"
            className="hidden p-1 text-foreground transition-colors hover:text-muted-brown sm:inline-flex"
          >
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 20.5s-7.5-4.7-9.5-9A5.4 5.4 0 0 1 12 6.4a5.4 5.4 0 0 1 9.5 5.1c-2 4.3-9.5 9-9.5 9Z"
              />
            </svg>
          </Link>

          <Link
            href="/cart"
            aria-label="Shopping bag"
            title="Shopping bag"
            className="relative p-1 text-foreground transition-colors hover:text-muted-brown"
          >
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 8.5h12l1 11.5H5L6 8.5Z"
              />
              <path strokeLinecap="round" d="M9 8.5V7a3 3 0 0 1 6 0v1.5" />
            </svg>
            {liveCartCount > 0 ? (
              <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-foreground px-1 text-[9px] font-medium text-background">
                {liveCartCount}
              </span>
            ) : null}
          </Link>
        </div>
      </div>

      {/* Mobile & Tablet Category Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile categories"
          className="border-t border-hairline bg-background px-6 py-6 lg:hidden"
        >
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {ATELIER_CATEGORIES.map((category) => (
              <li key={category.slug}>
                <Link
                  href={`/products?category=${encodeURIComponent(category.name)}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-xs uppercase tracking-[0.2em] text-muted-brown transition-colors hover:text-foreground"
                >
                  {category.name}
                </Link>
              </li>
            ))}
            <li className="border-t border-hairline pt-3 sm:col-span-2">
              {isCustomer && user ? (
                <div className="space-y-3">
                  <div>
                    <p className="font-serif text-base text-foreground">
                      {user.name}
                    </p>
                    <p className="text-xs text-muted-brown">{user.email}</p>
                  </div>
                  <div className="flex flex-wrap gap-6">
                    <Link
                      href="/orders"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-xs uppercase tracking-[0.2em] text-foreground"
                    >
                      My Orders
                    </Link>
                    <Link
                      href="/wishlist"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-xs uppercase tracking-[0.2em] text-foreground"
                    >
                      Wishlist
                    </Link>
                    <Link
                      href="/cart"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-xs uppercase tracking-[0.2em] text-foreground"
                    >
                      Bag {liveCartCount > 0 ? `(${liveCartCount})` : ""}
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="text-xs uppercase tracking-[0.2em] text-muted-brown transition-colors hover:text-foreground"
                    >
                      Logout
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-6">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-xs uppercase tracking-[0.2em] text-foreground"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-xs uppercase tracking-[0.2em] text-foreground"
                  >
                    Create Account
                  </Link>
                  <Link
                    href="/wishlist"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-xs uppercase tracking-[0.2em] text-foreground"
                  >
                    Wishlist
                  </Link>
                  <Link
                    href="/cart"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-xs uppercase tracking-[0.2em] text-foreground"
                  >
                    Bag {liveCartCount > 0 ? `(${liveCartCount})` : ""}
                  </Link>
                </div>
              )}
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
