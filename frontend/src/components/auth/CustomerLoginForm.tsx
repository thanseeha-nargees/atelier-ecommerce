"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState, useSyncExternalStore } from "react";
import { loginUser } from "@/lib/api/auth";
import { getSafeRedirectPath } from "@/lib/auth/redirect";
import {
  clearAuthSession,
  getAuthSessionSnapshot,
  getServerAuthSessionSnapshot,
  setAuthSession,
  subscribeToAuthChange,
} from "@/lib/auth/storage";
import type { AuthUser } from "@/types/auth";

interface FieldErrors {
  email?: string;
  password?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function CustomerLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect");
  const redirectTarget = getSafeRedirectPath(rawRedirect, "/products");
  const resetSuccess = searchParams.get("reset") === "success";

  const sessionSnapshot = useSyncExternalStore(
    subscribeToAuthChange,
    getAuthSessionSnapshot,
    getServerAuthSessionSnapshot,
  );
  const existingUser: AuthUser | null = sessionSnapshot
    ? (JSON.parse(sessionSnapshot) as AuthUser)
    : null;
  const isAuthenticatedCustomer = existingUser?.role === "customer";

  useEffect(() => {
    if (isAuthenticatedCustomer) {
      router.replace(redirectTarget);
    }
  }, [isAuthenticatedCustomer, redirectTarget, router]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validateFields(): boolean {
    const errors: FieldErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.email = "Please enter a valid email address.";
    }

    if (!password) {
      errors.password = "Password is required.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!validateFields()) return;

    setIsSubmitting(true);
    try {
      const response = await loginUser({
        email: email.trim().toLowerCase(),
        password,
      });

      if (response.data.user.role !== "customer") {
        clearAuthSession();
        setFormError(
          "Please sign in with a customer account. Administrators should use /admin/login.",
        );
        return;
      }

      setAuthSession(response.data.accessToken, response.data.user);
      router.replace(redirectTarget);
    } catch (error: unknown) {
      clearAuthSession();
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to sign in. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isAuthenticatedCustomer) {
    return (
      <div className="py-12 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#615E58]">
          Redirecting...
        </p>
      </div>
    );
  }

  const registerHref = rawRedirect
    ? `/register?redirect=${encodeURIComponent(redirectTarget)}`
    : "/register";

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
      {resetSuccess && !formError ? (
        <div
          role="status"
          className="border border-[#D8C4A8] bg-[#E8E2DA]/70 px-4 py-2.5 text-xs leading-relaxed text-[#3D0014]"
        >
          Your password has been updated. Please sign in with your new password.
        </div>
      ) : null}

      {formError ? (
        <div
          role="alert"
          className="border border-[#3D0014]/30 bg-[#E8E2DA] px-4 py-2.5 text-xs leading-relaxed text-[#3D0014]"
        >
          {formError}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="customer-login-email"
          className="block text-[10px] font-medium uppercase tracking-[0.22em] text-[#615E58]"
        >
          Email
        </label>
        <input
          id="customer-login-email"
          name="email"
          type="email"
          autoComplete="email"
          disabled={isSubmitting}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }
          }}
          placeholder="you@example.com"
          className="mt-1 w-full border-0 border-b border-[#D8C4A8] bg-transparent px-0 py-2 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 transition-colors focus:border-[#3D0014] focus:outline-none disabled:opacity-60"
        />
        {fieldErrors.email ? (
          <p className="mt-1.5 text-xs text-[#3D0014]">{fieldErrors.email}</p>
        ) : null}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label
            htmlFor="customer-login-password"
            className="block text-[10px] font-medium uppercase tracking-[0.22em] text-[#615E58]"
          >
            Password
          </label>
          <Link
            href="/forgot-password"
            className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#3D0014] underline decoration-[#D8C4A8] underline-offset-4 transition-colors hover:decoration-[#3D0014]"
          >
            Forgot Password?
          </Link>
        </div>
        <div className="relative mt-1">
          <input
            id="customer-login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            disabled={isSubmitting}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }
            }}
            placeholder="Enter your password"
            className="w-full border-0 border-b border-[#D8C4A8] bg-transparent py-2 pr-12 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 transition-colors focus:border-[#3D0014] focus:outline-none disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[#615E58] transition-colors hover:text-[#3D0014]"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        {fieldErrors.password ? (
          <p className="mt-1.5 text-xs text-[#3D0014]">{fieldErrors.password}</p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-md bg-[#3D0014] px-6 py-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#FFFFFF] transition-colors hover:bg-[#5A1428] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Signing In..." : "Sign In"}
      </button>

      <div className="pt-1 text-center text-xs text-[#615E58]">
        Don&apos;t have an account yet?{" "}
        <Link
          href={registerHref}
          className="font-medium text-[#3D0014] underline decoration-[#D8C4A8] underline-offset-4 transition-colors hover:decoration-[#3D0014]"
        >
          Create account
        </Link>
      </div>
    </form>
  );
}
