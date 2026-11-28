"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { AuthApiError, fetchCurrentUser } from "@/lib/api/auth";
import {
  clearAuthSession,
  getAccessToken,
  getAdminSessionSnapshot,
  getServerAuthSessionSnapshot,
  getStoredUser,
  setAuthSession,
  subscribeToAuthChange,
} from "@/lib/auth/storage";
import type { AuthUser } from "@/types/auth";

interface AdminShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

const NAV_ITEMS = [
  { label: "Dashboard", href: "/admin/dashboard" },
  { label: "Products", href: "/admin/products" },
  { label: "Add Product", href: "/admin/products/new" },
] as const;

export function AdminShell({ title, subtitle, children }: AdminShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const authSnapshot = useSyncExternalStore(
    subscribeToAuthChange,
    getAdminSessionSnapshot,
    getServerAuthSessionSnapshot,
  );

  const adminUser: AuthUser | null = authSnapshot
    ? (JSON.parse(authSnapshot) as AuthUser)
    : null;

  useEffect(() => {
    const token = getAccessToken();
    const storedUser = getStoredUser();

    if (!token) {
      router.replace("/admin/login");
      return;
    }

    if (storedUser && storedUser.role !== "admin") {
      router.replace("/admin/login");
      return;
    }

    const controller = new AbortController();

    fetchCurrentUser(token, controller.signal)
      .then((freshUser) => {
        if (freshUser.role !== "admin") {
          router.replace("/admin/login");
          return;
        }

        const hasChanged =
          !storedUser ||
          storedUser.id !== freshUser.id ||
          storedUser.name !== freshUser.name ||
          storedUser.email !== freshUser.email ||
          storedUser.role !== freshUser.role ||
          storedUser.isActive !== freshUser.isActive;

        if (hasChanged) {
          setAuthSession(token, freshUser);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        if (
          error instanceof AuthApiError &&
          (error.status === 401 || error.status === 403)
        ) {
          clearAuthSession();
          router.replace("/admin/login");
          return;
        }

        if (!storedUser || storedUser.role !== "admin") {
          router.replace("/admin/login");
        }
      });

    return () => controller.abort();
  }, [authSnapshot, router]);

  function handleLogout() {
    clearAuthSession();
    router.replace("/admin/login");
  }

  if (!adminUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
          Verifying Session...
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-hairline bg-surface/60 lg:flex">
        <div>
          <div className="border-b border-hairline px-7 py-6">
            <Link
              href="/admin/dashboard"
              className="font-serif text-2xl tracking-[0.28em] text-foreground"
            >
              ATELIER
            </Link>
            <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
              House Administration
            </p>
          </div>

          <nav aria-label="Admin navigation" className="px-4 py-6">
            <ul className="space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`block px-4 py-3 text-[11px] font-medium uppercase tracking-[0.2em] transition-colors ${
                        isActive
                          ? "bg-foreground text-background"
                          : "text-muted-brown hover:bg-surface-elevated hover:text-foreground"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="mt-6 border-t border-hairline pt-6">
              <Link
                href="/"
                className="block px-4 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-brown transition-colors hover:bg-surface-elevated hover:text-foreground"
              >
                View Store ↗
              </Link>
            </div>
          </nav>
        </div>

        <div className="border-t border-hairline px-7 py-5">
          <p className="text-xs font-medium text-foreground">{adminUser.name}</p>
          <p className="mt-0.5 truncate text-[11px] text-muted-brown">
            {adminUser.email}
          </p>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-hairline bg-background/95 backdrop-blur-md">
          <div className="flex h-20 items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6 lg:px-10">
            <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                aria-label="Toggle admin menu"
                className="shrink-0 p-2 text-foreground lg:hidden"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  {sidebarOpen ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 7.5h16.5M3.75 12h16.5M3.75 16.5h16.5" />
                  )}
                </svg>
              </button>

              <div className="min-w-0">
                <h1 className="truncate font-serif text-xl font-normal tracking-tight text-foreground sm:text-3xl">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="hidden text-xs text-muted-brown sm:block">
                    {subtitle}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-4 sm:gap-6">
              <div className="hidden text-right sm:block">
                <p className="text-xs font-medium text-foreground">
                  {adminUser.name}
                </p>
                <p className="text-[10px] uppercase tracking-[0.2em] text-warm-taupe">
                  {adminUser.role}
                </p>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="rounded-md border border-hairline bg-transparent px-4 py-2 text-[11px] font-medium uppercase tracking-[0.2em] text-foreground transition-colors hover:border-foreground hover:bg-foreground hover:text-background"
              >
                Logout
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {sidebarOpen ? (
            <nav
              aria-label="Mobile admin navigation"
              className="border-t border-hairline bg-surface px-6 py-4 lg:hidden"
            >
              <ul className="space-y-2">
                {NAV_ITEMS.map((item) => {
                  const isActive = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setSidebarOpen(false)}
                        className={`block px-3 py-2 text-[11px] font-medium uppercase tracking-[0.2em] ${
                          isActive
                            ? "bg-foreground text-background"
                            : "text-muted-brown hover:text-foreground"
                        }`}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
                <li className="border-t border-hairline pt-2">
                  <Link
                    href="/"
                    onClick={() => setSidebarOpen(false)}
                    className="block px-3 py-2 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-brown hover:text-foreground"
                  >
                    View Store ↗
                  </Link>
                </li>
              </ul>
            </nav>
          ) : null}
        </header>

        <main className="flex-1 px-6 py-8 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
