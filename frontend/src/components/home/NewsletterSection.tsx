"use client";

import { type FormEvent, useState } from "react";

export function NewsletterSection() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
    setEmail("");
  }

  return (
    <section className="border-b border-hairline bg-surface py-20 lg:py-24">
      <div className="mx-auto max-w-2xl px-6 text-center lg:px-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
          Private Correspondence
        </p>
        <h2 className="mt-3 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
          Receive Seasonal Notes from the House
        </h2>
        <p className="mt-4 text-sm leading-7 text-muted-brown">
          Early access to new releases, studio dispatches, and private viewing
          invitations. Sent sparingly.
        </p>

        {submitted ? (
          <p className="mt-8 border border-hairline bg-background px-6 py-4 text-xs uppercase tracking-[0.18em] text-foreground">
            Thank you. Your address has been noted for our next dispatch.
          </p>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row"
          >
            <label htmlFor="newsletter-email" className="sr-only">
              Email address
            </label>
            <input
              id="newsletter-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Enter your email"
              className="flex-1 border border-hairline bg-background px-4 py-3 text-sm text-foreground placeholder:text-warm-taupe focus:border-foreground focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-md bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
            >
              Subscribe
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
