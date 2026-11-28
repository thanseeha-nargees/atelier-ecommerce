"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { registerCustomer } from "@/lib/api/auth";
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
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_COMPLEXITY = /^(?=.*[A-Za-z])(?=.*\d).+$/;

export function CustomerRegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect");
  const redirectTarget = getSafeRedirectPath(rawRedirect, "/");
  const hasSubmittedRef = useRef(false);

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
    if (isAuthenticatedCustomer && !hasSubmittedRef.current) {
      router.replace(redirectTarget);
    }
  }, [isAuthenticatedCustomer, redirectTarget, router]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validateFields(): boolean {
    const errors: FieldErrors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      errors.name = "Name must be at least 2 characters.";
    }

    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.email = "Please enter a valid email address.";
    }

    if (password.length < 8) {
      errors.password = "Password must be at least 8 characters.";
    } else if (!PASSWORD_COMPLEXITY.test(password)) {
      errors.password = "Password must include at least one letter and one number.";
    }

    if (confirmPassword !== password) {
      errors.confirmPassword = "Passwords do not match.";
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
      const response = await registerCustomer({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });

      hasSubmittedRef.current = true;
      setAuthSession(response.data.accessToken, response.data.user);
      router.replace(redirectTarget);
    } catch (error: unknown) {
      clearAuthSession();
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to create account. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isAuthenticatedCustomer) {
    return (
      <div className="py-12 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
          Redirecting...
        </p>
      </div>
    );
  }

  const loginHref = rawRedirect
    ? `/login?redirect=${encodeURIComponent(redirectTarget)}`
    : "/login";

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
      {formError ? (
        <div
          role="alert"
          className="border border-foreground/25 bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-foreground"
        >
          {formError}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="customer-register-name"
          className="block text-[11px] font-medium uppercase tracking-[0.14em] text-warm-taupe"
        >
          Full Name
        </label>
        <input
          id="customer-register-name"
          name="name"
          type="text"
          autoComplete="name"
          disabled={isSubmitting}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (fieldErrors.name) {
              setFieldErrors((prev) => ({ ...prev, name: undefined }));
            }
          }}
          placeholder="Your full name"
          className="mt-0.5 h-[42px] w-full border-0 border-b border-hairline bg-transparent px-0 text-[14px] text-foreground placeholder:text-[14px] placeholder:text-warm-taupe/70 transition-colors focus:border-foreground focus:outline-none disabled:opacity-60 sm:text-[15px]"
        />
        {fieldErrors.name ? (
          <p className="mt-1 text-xs text-[#8B261D]">{fieldErrors.name}</p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="customer-register-email"
          className="block text-[11px] font-medium uppercase tracking-[0.14em] text-warm-taupe"
        >
          Email
        </label>
        <input
          id="customer-register-email"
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
          className="mt-0.5 h-[42px] w-full border-0 border-b border-hairline bg-transparent px-0 text-[14px] text-foreground placeholder:text-[14px] placeholder:text-warm-taupe/70 transition-colors focus:border-foreground focus:outline-none disabled:opacity-60 sm:text-[15px]"
        />
        {fieldErrors.email ? (
          <p className="mt-1 text-xs text-[#8B261D]">{fieldErrors.email}</p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="customer-register-password"
          className="block text-[11px] font-medium uppercase tracking-[0.14em] text-warm-taupe"
        >
          Password
        </label>
        <div className="relative mt-0.5">
          <input
            id="customer-register-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            disabled={isSubmitting}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }
            }}
            placeholder="Minimum 8 characters with letters & numbers"
            className="h-[42px] w-full border-0 border-b border-hairline bg-transparent pr-12 text-[14px] text-foreground placeholder:text-[14px] placeholder:text-warm-taupe/70 transition-colors focus:border-foreground focus:outline-none disabled:opacity-60 sm:text-[15px]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-brown transition-colors hover:text-foreground"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        {fieldErrors.password ? (
          <p className="mt-1 text-xs text-[#8B261D]">{fieldErrors.password}</p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="customer-register-confirm"
          className="block text-[11px] font-medium uppercase tracking-[0.14em] text-warm-taupe"
        >
          Confirm Password
        </label>
        <div className="relative mt-0.5">
          <input
            id="customer-register-confirm"
            name="confirmPassword"
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            disabled={isSubmitting}
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              if (fieldErrors.confirmPassword) {
                setFieldErrors((prev) => ({
                  ...prev,
                  confirmPassword: undefined,
                }));
              }
            }}
            placeholder="Re-enter your password"
            className="h-[42px] w-full border-0 border-b border-hairline bg-transparent pr-12 text-[14px] text-foreground placeholder:text-[14px] placeholder:text-warm-taupe/70 transition-colors focus:border-foreground focus:outline-none disabled:opacity-60 sm:text-[15px]"
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            aria-label={
              showConfirmPassword
                ? "Hide confirm password"
                : "Show confirm password"
            }
            className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-brown transition-colors hover:text-foreground"
          >
            {showConfirmPassword ? "Hide" : "Show"}
          </button>
        </div>
        {fieldErrors.confirmPassword ? (
          <p className="mt-1 text-xs text-[#8B261D]">
            {fieldErrors.confirmPassword}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="mt-2 h-[48px] w-full bg-foreground px-6 text-[11px] font-medium uppercase tracking-[0.2em] text-background transition-colors hover:bg-muted-brown disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Creating Account..." : "Create Account"}
      </button>

      <div className="pt-1 text-center text-[13px] text-muted-brown">
        Already have an account?{" "}
        <Link
          href={loginHref}
          className="font-medium text-foreground underline decoration-hairline underline-offset-4 transition-colors hover:decoration-foreground"
        >
          Sign in
        </Link>
      </div>
    </form>
  );
}
