import type { Metadata } from "next";
import Link from "next/link";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";

export const metadata: Metadata = {
  title: "Admin Sign In — ATELIER",
  description: "Administrative sign-in portal for ATELIER.",
};

export default function AdminLoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-hairline">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-10">
          <Link
            href="/"
            className="font-serif text-2xl tracking-[0.28em] text-foreground transition-opacity hover:opacity-80"
          >
            ATELIER
          </Link>
          <Link
            href="/"
            className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-brown transition-colors hover:text-foreground"
          >
            Return to Storefront
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="w-full max-w-md border border-hairline bg-surface/50 p-8 sm:p-10">
          <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
            House Administration
          </p>
          <h1 className="mt-3 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
            Admin Sign In
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-brown">
            Enter your administrator credentials to access catalog management.
          </p>

          <AdminLoginForm />
        </div>
      </main>
    </div>
  );
}
