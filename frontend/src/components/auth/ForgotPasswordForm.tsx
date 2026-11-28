"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { requestPasswordReset } from "@/lib/api/auth";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldError(null);
    setFormError(null);

    const trimmed = email.trim();
    if (!trimmed) {
      setFieldError("Email address is required.");
      return;
    }
    if (!EMAIL_PATTERN.test(trimmed)) {
      setFieldError("Please enter a valid email address.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await requestPasswordReset(trimmed.toLowerCase());
      setSuccessMessage(result.message);
    } catch (error: unknown) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to process your request. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (successMessage) {
    return (
      <div className="mt-6 space-y-5">
        <div
          role="status"
          className="border border-[#D8C4A8] bg-[#E8E2DA]/70 px-4 py-3.5 text-xs leading-relaxed text-[#1B1C1A]"
        >
          {successMessage}
        </div>
        <Link
          href="/login"
          className="block w-full rounded-md bg-[#3D0014] px-6 py-3 text-center text-[11px] font-medium uppercase tracking-[0.24em] text-[#FFFFFF] transition-colors hover:bg-[#5A1428]"
        >
          Return to Sign In
        </Link>
      </div>
    );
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
          htmlFor="forgot-password-email"
          className="block text-[10px] font-medium uppercase tracking-[0.22em] text-[#615E58]"
        >
          Email Address
        </label>
        <input
          id="forgot-password-email"
          name="email"
          type="email"
          autoComplete="email"
          disabled={isSubmitting}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (fieldError) setFieldError(null);
          }}
          placeholder="you@example.com"
          className="mt-1 w-full border-0 border-b border-[#D8C4A8] bg-transparent px-0 py-2 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 transition-colors focus:border-[#3D0014] focus:outline-none disabled:opacity-60"
        />
        {fieldError ? (
          <p className="mt-1.5 text-xs text-[#3D0014]">{fieldError}</p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-md bg-[#3D0014] px-6 py-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#FFFFFF] transition-colors hover:bg-[#5A1428] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Sending Reset Link..." : "Send Reset Link"}
      </button>

      <div className="pt-1 text-center text-xs text-[#615E58]">
        Remembered your password?{" "}
        <Link
          href="/login"
          className="font-medium text-[#3D0014] underline decoration-[#D8C4A8] underline-offset-4 transition-colors hover:decoration-[#3D0014]"
        >
          Back to Sign In
        </Link>
      </div>
    </form>
  );
}
