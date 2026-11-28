"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { resetPassword, verifyPasswordResetToken } from "@/lib/api/auth";

const PASSWORD_COMPLEXITY = /^(?=.*[A-Za-z])(?=.*\d).+$/;

interface FieldErrors {
  password?: string;
  confirmPassword?: string;
}

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";

  const [tokenState, setTokenState] = useState<{
    checkedKey: string;
    valid: boolean;
    error: string | null;
  }>({
    checkedKey: "",
    valid: false,
    error: null,
  });

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isVerifying = Boolean(token) && tokenState.checkedKey !== token;

  useEffect(() => {
    if (!token) return;

    const controller = new AbortController();
    verifyPasswordResetToken(token, controller.signal)
      .then(() => {
        setTokenState({ checkedKey: token, valid: true, error: null });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setTokenState({
          checkedKey: token,
          valid: false,
          error:
            error instanceof Error
              ? error.message
              : "This password reset link is invalid or has expired.",
        });
      });

    return () => controller.abort();
  }, [token]);

  if (!token) {
    return (
      <div className="mt-6 space-y-5">
        <div
          role="alert"
          className="border border-[#3D0014]/30 bg-[#E8E2DA] px-4 py-3 text-xs leading-relaxed text-[#3D0014]"
        >
          No password reset token was provided. Please request a new reset link.
        </div>
        <Link
          href="/forgot-password"
          className="block w-full rounded-md bg-[#3D0014] px-6 py-3 text-center text-[11px] font-medium uppercase tracking-[0.24em] text-[#FFFFFF] transition-colors hover:bg-[#5A1428]"
        >
          Request New Link
        </Link>
      </div>
    );
  }

  if (isVerifying) {
    return (
      <div className="mt-8 py-8 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#615E58]">
          Verifying Reset Link...
        </p>
      </div>
    );
  }

  if (!tokenState.valid) {
    return (
      <div className="mt-6 space-y-5">
        <div
          role="alert"
          className="border border-[#3D0014]/30 bg-[#E8E2DA] px-4 py-3 text-xs leading-relaxed text-[#3D0014]"
        >
          {tokenState.error ?? "This password reset link is invalid or has expired."}
        </div>
        <Link
          href="/forgot-password"
          className="block w-full rounded-md bg-[#3D0014] px-6 py-3 text-center text-[11px] font-medium uppercase tracking-[0.24em] text-[#FFFFFF] transition-colors hover:bg-[#5A1428]"
        >
          Request New Link
        </Link>
        <div className="text-center text-xs text-[#615E58]">
          <Link
            href="/login"
            className="font-medium text-[#3D0014] underline decoration-[#D8C4A8] underline-offset-4 transition-colors hover:decoration-[#3D0014]"
          >
            Back to Sign In
          </Link>
        </div>
      </div>
    );
  }

  function validateFields(): boolean {
    const errors: FieldErrors = {};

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
      await resetPassword({ token, password });
      router.replace("/login?reset=success");
    } catch (error: unknown) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to reset password. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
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
          htmlFor="reset-password"
          className="block text-[10px] font-medium uppercase tracking-[0.22em] text-[#615E58]"
        >
          New Password
        </label>
        <div className="relative mt-1">
          <input
            id="reset-password"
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

      <div>
        <label
          htmlFor="reset-password-confirm"
          className="block text-[10px] font-medium uppercase tracking-[0.22em] text-[#615E58]"
        >
          Confirm New Password
        </label>
        <div className="relative mt-1">
          <input
            id="reset-password-confirm"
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
            placeholder="Re-enter your new password"
            className="w-full border-0 border-b border-[#D8C4A8] bg-transparent py-2 pr-12 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 transition-colors focus:border-[#3D0014] focus:outline-none disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            aria-label={
              showConfirmPassword
                ? "Hide confirm password"
                : "Show confirm password"
            }
            className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[#615E58] transition-colors hover:text-[#3D0014]"
          >
            {showConfirmPassword ? "Hide" : "Show"}
          </button>
        </div>
        {fieldErrors.confirmPassword ? (
          <p className="mt-1.5 text-xs text-[#3D0014]">
            {fieldErrors.confirmPassword}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-md bg-[#3D0014] px-6 py-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#FFFFFF] transition-colors hover:bg-[#5A1428] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Updating Password..." : "Reset Password"}
      </button>
    </form>
  );
}
