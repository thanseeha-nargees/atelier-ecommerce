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
import { SearchOverlay } from "./SearchOverlay";

interface HeaderProps {
  overlay?: boolean;
}

export function Header({ overlay = false }: HeaderProps) {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const searchTriggerRef = useRef<HTMLButtonElement | null>(null);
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
  const isAdmin = user?.role === "admin";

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

  useEffect(() => {
    let rafId = 0;
    const syncScrollState = () => {
      setIsScrolled(window.scrollY > 12);
    };

    rafId = window.requestAnimationFrame(syncScrollState);
    window.addEventListener("scroll", syncScrollState, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", syncScrollState);
    };
  }, []);

  function handleLogout() {
    const redirectPath = isAdmin ? "/admin/login" : "/login";
    clearAuthSession();
    notifyCartChanged(0);
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    router.push(redirectPath);
  }

  function handleOpenSearch() {
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    setSearchOpen((prev) => !prev);
  }

  return (
    <header
      className={`${
        overlay
          ? "fixed top-0 left-0 right-0 z-50"
          : "sticky top-0 z-40"
      } bg-transparent px-3 pt-4 sm:px-4 md:px-8`}
    >
      <div
        className={`mx-auto max-w-7xl rounded-2xl border backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-300 ease-out ${
          isScrolled
            ? "border-[#E5DACB] bg-[#FAF6F0]/98 shadow-md"
            : "border-[#E5DACB] bg-[#FAF6F0]/95 shadow-md"
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-3.5 py-3 sm:px-6 sm:py-3.5 md:px-8">
        {/* Left: Mobile Menu Trigger + ATELIER Wordmark */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            className="inline-flex items-center justify-center p-1.5 text-[#5A1428] transition-opacity hover:opacity-75 lg:hidden"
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

          <Link
            href="/"
            className="font-serif text-lg font-normal tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-80 sm:text-[26px] sm:tracking-[0.28em]"
          >
            ATELIER
          </Link>
        </div>

        {/* Right: Search, Wishlist, My Orders, Shopping Bag, Account */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-5">
          <button
            ref={searchTriggerRef}
            type="button"
            onClick={handleOpenSearch}
            aria-label="Search collection"
            aria-expanded={searchOpen}
            title="Search collection"
            className="p-1 text-[#5A1428] transition-transform duration-200 hover:-translate-y-0.5 hover:opacity-80"
          >
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4}>
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="m20 20-3.5-3.5" />
            </svg>
          </button>

          <Link
            href="/wishlist"
            aria-label="Wishlist"
            title="Wishlist"
            className="inline-flex p-1 text-[#5A1428] transition-transform duration-200 hover:-translate-y-0.5 hover:opacity-80"
          >
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 20.5s-7.5-4.7-9.5-9A5.4 5.4 0 0 1 12 6.4a5.4 5.4 0 0 1 9.5 5.1c-2 4.3-9.5 9-9.5 9Z"
              />
            </svg>
          </Link>

          {isCustomer && user ? (
            <Link
              href="/orders"
              aria-label="My Orders"
              title="My Orders"
              className="inline-flex items-center gap-1.5 p-1 text-[#5A1428] transition-transform duration-200 hover:-translate-y-0.5 hover:opacity-80"
            >
              <svg
                className="h-[18px] w-[18px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.4}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
                />
              </svg>
              <span className="hidden text-[11px] uppercase tracking-[0.16em] lg:inline">
                My Orders
              </span>
            </Link>
          ) : null}

          <Link
            href="/cart"
            aria-label="Shopping bag"
            title="Shopping bag"
            className="relative p-1 text-[#5A1428] transition-transform duration-200 hover:-translate-y-0.5 hover:opacity-80"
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
              <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#5A1428] px-1 text-[9px] font-medium text-[#FBF9F6]">
                {liveCartCount}
              </span>
            ) : null}
          </Link>

          <div ref={accountMenuRef} className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((open) => !open)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              aria-label={
                (isCustomer || isAdmin) && user
                  ? `Account: ${user.name}`
                  : "Account"
              }
              title={
                (isCustomer || isAdmin) && user
                  ? `Account (${user.name})`
                  : "Account"
              }
              className="inline-flex items-center p-1 text-[#5A1428] transition-transform duration-200 hover:-translate-y-0.5 hover:opacity-80"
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
            </button>

            {accountMenuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-full z-50 mt-2 w-60 border border-[#D8C4A8] bg-[#FBF9F6] p-4 shadow-sm"
              >
                {isCustomer && user ? (
                  <div className="space-y-3">
                    <div className="border-b border-[#D8C4A8]/70 pb-3">
                      <p className="truncate font-serif text-base text-[#5A1428]">
                        {user.name}
                      </p>
                      <p className="truncate text-xs text-[#615E58]">
                        {user.email}
                      </p>
                    </div>
                    <div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="w-full text-left text-xs uppercase tracking-[0.18em] text-[#5A1428] transition-opacity hover:opacity-75"
                      >
                        Logout
                      </button>
                    </div>
                  </div>
                ) : isAdmin && user ? (
                  <div className="space-y-3">
                    <div className="border-b border-[#D8C4A8]/70 pb-3">
                      <p className="text-[10px] uppercase tracking-[0.18em] text-[#615E58]">
                        Admin Account
                      </p>
                      <p className="mt-1 truncate font-serif text-base text-[#5A1428]">
                        {user.name}
                      </p>
                      <p className="truncate text-xs text-[#615E58]">
                        {user.email}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2.5">
                      <Link
                        href="/admin/dashboard"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="text-xs uppercase tracking-[0.18em] text-[#1B1C1A] transition-colors hover:text-[#5A1428]"
                      >
                        Admin Dashboard
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="w-full text-left text-xs uppercase tracking-[0.18em] text-[#5A1428] transition-opacity hover:opacity-75"
                      >
                        Logout
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    <p className="border-b border-[#D8C4A8]/70 pb-2 text-[11px] uppercase tracking-[0.18em] text-[#5A1428]">
                      Customer Account
                    </p>
                    <Link
                      href="/login"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="text-xs uppercase tracking-[0.18em] text-[#1B1C1A] transition-colors hover:text-[#5A1428]"
                    >
                      Sign In
                    </Link>
                    <Link
                      href="/register"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="text-xs uppercase tracking-[0.18em] text-[#1B1C1A] transition-colors hover:text-[#5A1428]"
                    >
                      Create Account
                    </Link>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Category Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile categories"
          className="border-t border-[#E5DACB] px-6 py-6 lg:hidden"
        >
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <li>
              <button
                type="button"
                onClick={handleOpenSearch}
                className="block text-left text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
              >
                Search Collection
              </button>
            </li>
            <li>
              <Link
                href="/products"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
              >
                Shop All
              </Link>
            </li>
            {ATELIER_CATEGORIES.map((category) => (
              <li key={category.slug}>
                <Link
                  href={`/products?category=${encodeURIComponent(category.name)}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
                >
                  {category.name}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/wishlist"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
              >
                Wishlist
              </Link>
            </li>
            {isCustomer && user ? (
              <li>
                <Link
                  href="/orders"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
                >
                  My Orders
                </Link>
              </li>
            ) : null}
            <li className="border-t border-[#D8C4A8]/70 pt-3 sm:col-span-2">
              {isCustomer && user ? (
                <div className="space-y-3">
                  <div>
                    <p className="font-serif text-base text-[#5A1428]">
                      {user.name}
                    </p>
                    <p className="text-xs text-[#615E58]">{user.email}</p>
                  </div>
                  <div className="flex flex-wrap gap-6">
                    <Link
                      href="/cart"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
                    >
                      Bag {liveCartCount > 0 ? `(${liveCartCount})` : ""}
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
                    >
                      Logout
                    </button>
                  </div>
                </div>
              ) : isAdmin && user ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.18em] text-[#615E58]">
                      Admin Account
                    </p>
                    <p className="mt-0.5 font-serif text-base text-[#5A1428]">
                      {user.name}
                    </p>
                    <p className="text-xs text-[#615E58]">{user.email}</p>
                  </div>
                  <div className="flex flex-wrap gap-6">
                    <Link
                      href="/admin/dashboard"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
                    >
                      Admin Dashboard
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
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
                    className="text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
                  >
                    Create Account
                  </Link>
                  <Link
                    href="/cart"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-xs uppercase tracking-[0.2em] text-[#5A1428] transition-opacity hover:opacity-75"
                  >
                    Bag {liveCartCount > 0 ? `(${liveCartCount})` : ""}
                  </Link>
                </div>
              )}
            </li>
          </ul>
        </nav>
      )}
      </div>

      <SearchOverlay
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        triggerRef={searchTriggerRef}
      />
    </header>
  );
}
