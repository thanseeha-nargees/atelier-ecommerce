"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { AuthApiError, fetchCurrentUser, loginUser } from "@/lib/api/auth";
import {
  clearAuthSession,
  getAdminSession,
  setAuthSession,
} from "@/lib/auth/storage";

interface FieldErrors {
  email?: string;
  password?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AdminLoginForm() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const existingSession = getAdminSession();
    if (!existingSession) return;

    const controller = new AbortController();
    fetchCurrentUser(existingSession.token, controller.signal)
      .then((user) => {
        if (user.role === "admin") {
          setAuthSession(existingSession.token, user);
          router.replace("/admin/dashboard");
        }
      })
      .catch((error: unknown) => {
        if (
          error instanceof AuthApiError &&
          (error.status === 401 || error.status === 403)
        ) {
          clearAuthSession();
        }
      });

    return () => controller.abort();
  }, [router]);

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

      if (response.data.user.role !== "admin") {
        clearAuthSession();
        setFormError(
          "Access denied. This portal is restricted to ATELIER administrators.",
        );
        return;
      }

      setAuthSession(response.data.accessToken, response.data.user);
      router.push("/admin/dashboard");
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

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-6">
      {formError ? (
        <div
          role="alert"
          className="border border-foreground/25 bg-surface px-4 py-3 text-xs leading-relaxed text-foreground"
        >
          {formError}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="admin-email"
          className="block text-[11px] font-medium uppercase tracking-[0.2em] text-muted-brown"
        >
          Email Address
        </label>
        <input
          id="admin-email"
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
          placeholder="admin@atelier.com"
          className="mt-2 w-full border border-hairline bg-background px-4 py-3 text-sm text-foreground placeholder:text-warm-taupe focus:border-foreground focus:outline-none disabled:opacity-60"
        />
        {fieldErrors.email ? (
          <p className="mt-1.5 text-xs text-foreground">{fieldErrors.email}</p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="admin-password"
          className="block text-[11px] font-medium uppercase tracking-[0.2em] text-muted-brown"
        >
          Password
        </label>
        <input
          id="admin-password"
          name="password"
          type="password"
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
          className="mt-2 w-full border border-hairline bg-background px-4 py-3 text-sm text-foreground placeholder:text-warm-taupe focus:border-foreground focus:outline-none disabled:opacity-60"
        />
        {fieldErrors.password ? (
          <p className="mt-1.5 text-xs text-foreground">{fieldErrors.password}</p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-md bg-foreground px-6 py-3.5 text-[11px] font-medium uppercase tracking-[0.24em] text-background transition-colors hover:bg-muted-brown disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Signing In..." : "Sign In"}
      </button>
    </form>
  );
}
