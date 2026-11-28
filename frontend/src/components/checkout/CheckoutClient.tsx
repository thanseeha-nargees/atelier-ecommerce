"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { notifyCartChanged } from "@/lib/api/cart";
import {
  createOrder,
  fetchCheckoutSummary,
  verifyOrderPayment,
} from "@/lib/api/orders";
import {
  getAuthSessionSnapshot,
  getCustomerSession,
  getServerAuthSessionSnapshot,
  subscribeToAuthChange,
} from "@/lib/auth/storage";
import { formatPrice } from "@/lib/format";
import { loadRazorpayCheckoutScript } from "@/lib/razorpay";
import type { AuthUser } from "@/types/auth";
import type {
  CheckoutSummaryData,
  PaymentMethod,
  ShippingAddress,
} from "@/types/order";

interface AddressErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  houseApartment?: string;
  streetArea?: string;
  city?: string;
  state?: string;
  pinCode?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INDIAN_PHONE_PATTERN = /^(\+91[\-\s]?)?[6-9]\d{9}$/;
const INDIAN_PIN_PATTERN = /^\d{6}$/;

const PAYMENT_OPTIONS: ReadonlyArray<{
  id: PaymentMethod;
  title: string;
  subtitle: string;
}> = [
  {
    id: "upi",
    title: "UPI",
    subtitle: "Google Pay, PhonePe, Paytm, BHIM & all UPI apps",
  },
  {
    id: "credit_card",
    title: "Credit Card",
    subtitle: "Visa, Mastercard, RuPay & American Express",
  },
  {
    id: "debit_card",
    title: "Debit Card",
    subtitle: "All major domestic and international debit cards",
  },
  {
    id: "netbanking",
    title: "Net Banking",
    subtitle: "All major Indian banks via Razorpay",
  },
  {
    id: "cod",
    title: "Cash on Delivery",
    subtitle: "Pay in cash or UPI upon insured doorstep delivery",
  },
];

export function CheckoutClient() {
  const router = useRouter();
  const sessionSnapshot = useSyncExternalStore(
    subscribeToAuthChange,
    getAuthSessionSnapshot,
    getServerAuthSessionSnapshot,
  );
  const user: AuthUser | null = sessionSnapshot
    ? (JSON.parse(sessionSnapshot) as AuthUser)
    : null;
  const isCustomer = user?.role === "customer";

  const [reloadTick, setReloadTick] = useState(0);
  const [summaryState, setSummaryState] = useState<{
    loaded: boolean;
    data: CheckoutSummaryData | null;
    error: string | null;
  }>({ loaded: false, data: null, error: null });

  const [address, setAddress] = useState<ShippingAddress>({
    fullName: "",
    email: "",
    phone: "",
    houseApartment: "",
    streetArea: "",
    city: "",
    state: "",
    pinCode: "",
  });
  const [saveAddress, setSaveAddress] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi");
  const [fieldErrors, setFieldErrors] = useState<AddressErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [paymentStatusNote, setPaymentStatusNote] = useState<string | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!sessionSnapshot) {
      router.replace("/login?redirect=/checkout");
    }
  }, [sessionSnapshot, router]);

  useEffect(() => {
    const session = getCustomerSession();
    if (!session) return;

    const controller = new AbortController();
    fetchCheckoutSummary(session.token, controller.signal)
      .then((data) => {
        setSummaryState({ loaded: true, data, error: null });
        if (data.savedAddress) {
          setAddress(data.savedAddress);
        } else {
          setAddress((prev) => ({
            ...prev,
            fullName: prev.fullName || session.user.name,
            email: prev.email || session.user.email,
          }));
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setSummaryState({
          loaded: true,
          data: null,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load checkout details.",
        });
      });

    return () => controller.abort();
  }, [isCustomer, reloadTick]);

  function updateAddressField<K extends keyof ShippingAddress>(
    field: K,
    value: ShippingAddress[K],
  ) {
    setAddress((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function validateAddress(): boolean {
    const errors: AddressErrors = {};

    if (address.fullName.trim().length < 2) {
      errors.fullName = "Full name is required.";
    }
    if (!EMAIL_PATTERN.test(address.email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (!INDIAN_PHONE_PATTERN.test(address.phone.trim())) {
      errors.phone = "Enter a valid 10-digit Indian mobile number.";
    }
    if (!address.houseApartment.trim()) {
      errors.houseApartment = "House / Apartment is required.";
    }
    if (!address.streetArea.trim()) {
      errors.streetArea = "Street / Area is required.";
    }
    if (address.city.trim().length < 2) {
      errors.city = "City is required.";
    }
    if (address.state.trim().length < 2) {
      errors.state = "State is required.";
    }
    if (!INDIAN_PIN_PATTERN.test(address.pinCode.trim())) {
      errors.pinCode = "Enter a valid 6-digit PIN code.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handlePlaceOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlightRef.current) return;

    setSubmitError(null);
    setPaymentStatusNote(null);

    if (!validateAddress()) {
      setSubmitError("Please review the highlighted delivery details.");
      return;
    }

    const session = getCustomerSession();
    if (!session) {
      router.replace("/login?redirect=/checkout");
      return;
    }

    inFlightRef.current = true;
    setIsSubmitting(true);

    try {
      const normalizedAddress: ShippingAddress = {
        fullName: address.fullName.trim(),
        email: address.email.trim().toLowerCase(),
        phone: address.phone.trim(),
        houseApartment: address.houseApartment.trim(),
        streetArea: address.streetArea.trim(),
        city: address.city.trim(),
        state: address.state.trim(),
        pinCode: address.pinCode.trim(),
      };

      const created = await createOrder(session.token, {
        shippingAddress: normalizedAddress,
        deliveryMethod: "standard",
        paymentMethod,
        saveAddress,
      });

      if (paymentMethod === "cod" || !created.razorpay) {
        notifyCartChanged(0);
        router.replace(`/orders/${encodeURIComponent(created.order._id)}`);
        return;
      }

      setPaymentStatusNote("Initializing secure Razorpay payment...");
      const scriptLoaded = await loadRazorpayCheckoutScript();
      if (!scriptLoaded || !window.Razorpay) {
        throw new Error(
          "Unable to load Razorpay payment gateway. Please check your connection and try again.",
        );
      }

      const razorpayData = created.razorpay;
      const rzp = new window.Razorpay({
        key: razorpayData.keyId,
        amount: razorpayData.amount,
        currency: razorpayData.currency,
        name: "ATELIER",
        description: `Order ${created.order.orderNumber}`,
        order_id: razorpayData.orderId,
        prefill: {
          name: normalizedAddress.fullName,
          email: normalizedAddress.email,
          contact: normalizedAddress.phone,
        },
        method: {
          upi: paymentMethod === "upi",
          card:
            paymentMethod === "credit_card" || paymentMethod === "debit_card",
          netbanking: paymentMethod === "netbanking",
          wallet: false,
        },
        theme: {
          color: "#161412",
        },
        modal: {
          ondismiss: () => {
            inFlightRef.current = false;
            setIsSubmitting(false);
            setPaymentStatusNote(null);
            setSubmitError(
              "Payment window closed before completion. Your shopping bag has been preserved.",
            );
          },
        },
        handler: async (rzpResponse) => {
          setPaymentStatusNote("Verifying payment signature...");
          try {
            const verifiedOrder = await verifyOrderPayment(session.token, {
              orderId: created.order._id,
              razorpayOrderId: rzpResponse.razorpay_order_id,
              razorpayPaymentId: rzpResponse.razorpay_payment_id,
              razorpaySignature: rzpResponse.razorpay_signature,
            });
            notifyCartChanged(0);
            router.replace(`/orders/${encodeURIComponent(verifiedOrder._id)}`);
          } catch (verifyErr: unknown) {
            inFlightRef.current = false;
            setIsSubmitting(false);
            setPaymentStatusNote(null);
            setSubmitError(
              verifyErr instanceof Error
                ? verifyErr.message
                : "Payment verification failed. Please contact support.",
            );
          }
        },
      });

      rzp.on("payment.failed", (failure) => {
        inFlightRef.current = false;
        setIsSubmitting(false);
        setPaymentStatusNote(null);
        setSubmitError(
          failure.error?.description ||
            "Payment was declined. Please try another payment method.",
        );
      });

      rzp.open();
    } catch (err: unknown) {
      inFlightRef.current = false;
      setIsSubmitting(false);
      setPaymentStatusNote(null);
      setSubmitError(
        err instanceof Error ? err.message : "Unable to place your order.",
      );
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Minimal Luxury Checkout Header */}
      <header className="border-b border-hairline bg-background">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-10">
          <Link
            href="/cart"
            className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-brown transition-colors hover:text-foreground"
          >
            ← Back to Bag
          </Link>

          <Link
            href="/"
            className="font-serif text-2xl tracking-[0.28em] text-foreground"
          >
            ATELIER
          </Link>

          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-warm-taupe">
            <svg
              className="h-3.5 w-3.5 text-foreground"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
            >
              <rect x="4" y="11" width="16" height="10" rx="1" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            <span className="hidden sm:inline">Secure Checkout</span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-10 lg:px-10 lg:py-14">
        {!user ? (
          <div className="py-24 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
              Redirecting to Sign In...
            </p>
          </div>
        ) : !isCustomer ? (
          <div className="mx-auto max-w-lg border border-hairline bg-surface p-10 text-center">
            <h1 className="font-serif text-3xl text-foreground">
              Customer Account Required
            </h1>
            <p className="mt-3 text-sm text-muted-brown">
              Please sign in with a customer account to complete checkout.
            </p>
            <Link
              href="/login?redirect=/checkout"
              className="mt-6 inline-block bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-background"
            >
              Customer Sign In
            </Link>
          </div>
        ) : !summaryState.loaded ? (
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="h-64 w-full animate-pulse bg-surface" />
              <div className="h-44 w-full animate-pulse bg-surface" />
            </div>
            <div className="h-96 w-full animate-pulse bg-surface lg:col-span-5" />
          </div>
        ) : summaryState.error || !summaryState.data ? (
          <div className="border border-hairline bg-surface px-6 py-16 text-center">
            <p className="text-sm text-muted-brown">
              {summaryState.error ?? "Unable to load checkout summary."}
            </p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="mt-6 bg-foreground px-6 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-background"
            >
              Try Again
            </button>
          </div>
        ) : summaryState.data.cart.items.length === 0 ? (
          <div className="mx-auto max-w-xl border border-hairline bg-surface px-8 py-16 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
              Empty Bag
            </p>
            <h1 className="mt-3 font-serif text-3xl font-normal text-foreground">
              Your Shopping Bag is Empty
            </h1>
            <p className="mt-3 text-sm text-muted-brown">
              Add pieces to your bag before proceeding to checkout.
            </p>
            <Link
              href="/products"
              className="mt-8 inline-block bg-foreground px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-background"
            >
              Explore Collection
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handlePlaceOrder}
            noValidate
            className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-14"
          >
            {/* Left Column: Delivery, Shipping, Payment */}
            <div className="space-y-10 lg:col-span-7">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-warm-taupe">
                  Client Checkout
                </p>
                <h1 className="mt-2 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                  Delivery &amp; Payment
                </h1>
              </div>

              {submitError ? (
                <div
                  role="alert"
                  className="border border-foreground/30 bg-surface px-5 py-3.5 text-xs leading-relaxed text-foreground"
                >
                  {submitError}
                </div>
              ) : null}

              {paymentStatusNote ? (
                <div
                  role="status"
                  className="border border-hairline bg-surface px-5 py-3.5 text-xs uppercase tracking-[0.16em] text-foreground"
                >
                  {paymentStatusNote}
                </div>
              ) : null}

              {/* 1. Delivery Information */}
              <section className="border border-hairline bg-surface/35 p-6 sm:p-8">
                <h2 className="font-serif text-2xl font-normal text-foreground">
                  1. Delivery Information
                </h2>

                <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      disabled={isSubmitting}
                      value={address.fullName}
                      onChange={(e) =>
                        updateAddressField("fullName", e.target.value)
                      }
                      placeholder="Recipient full name"
                      className="mt-1.5 h-11 w-full border-0 border-b border-hairline bg-transparent px-0 text-sm text-foreground placeholder:text-warm-taupe/70 focus:border-foreground focus:outline-none"
                    />
                    {fieldErrors.fullName ? (
                      <p className="mt-1 text-xs text-[#8B261D]">
                        {fieldErrors.fullName}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label className="block text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                      Email *
                    </label>
                    <input
                      type="email"
                      disabled={isSubmitting}
                      value={address.email}
                      onChange={(e) =>
                        updateAddressField("email", e.target.value)
                      }
                      placeholder="you@example.com"
                      className="mt-1.5 h-11 w-full border-0 border-b border-hairline bg-transparent px-0 text-sm text-foreground placeholder:text-warm-taupe/70 focus:border-foreground focus:outline-none"
                    />
                    {fieldErrors.email ? (
                      <p className="mt-1 text-xs text-[#8B261D]">
                        {fieldErrors.email}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label className="block text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      disabled={isSubmitting}
                      value={address.phone}
                      onChange={(e) =>
                        updateAddressField("phone", e.target.value)
                      }
                      placeholder="10-digit mobile number"
                      className="mt-1.5 h-11 w-full border-0 border-b border-hairline bg-transparent px-0 text-sm text-foreground placeholder:text-warm-taupe/70 focus:border-foreground focus:outline-none"
                    />
                    {fieldErrors.phone ? (
                      <p className="mt-1 text-xs text-[#8B261D]">
                        {fieldErrors.phone}
                      </p>
                    ) : null}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                      House / Apartment *
                    </label>
                    <input
                      type="text"
                      disabled={isSubmitting}
                      value={address.houseApartment}
                      onChange={(e) =>
                        updateAddressField("houseApartment", e.target.value)
                      }
                      placeholder="Flat, Suite, House No., Building"
                      className="mt-1.5 h-11 w-full border-0 border-b border-hairline bg-transparent px-0 text-sm text-foreground placeholder:text-warm-taupe/70 focus:border-foreground focus:outline-none"
                    />
                    {fieldErrors.houseApartment ? (
                      <p className="mt-1 text-xs text-[#8B261D]">
                        {fieldErrors.houseApartment}
                      </p>
                    ) : null}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                      Street / Area *
                    </label>
                    <input
                      type="text"
                      disabled={isSubmitting}
                      value={address.streetArea}
                      onChange={(e) =>
                        updateAddressField("streetArea", e.target.value)
                      }
                      placeholder="Street, Locality, Landmark"
                      className="mt-1.5 h-11 w-full border-0 border-b border-hairline bg-transparent px-0 text-sm text-foreground placeholder:text-warm-taupe/70 focus:border-foreground focus:outline-none"
                    />
                    {fieldErrors.streetArea ? (
                      <p className="mt-1 text-xs text-[#8B261D]">
                        {fieldErrors.streetArea}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label className="block text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                      City *
                    </label>
                    <input
                      type="text"
                      disabled={isSubmitting}
                      value={address.city}
                      onChange={(e) =>
                        updateAddressField("city", e.target.value)
                      }
                      placeholder="Mumbai"
                      className="mt-1.5 h-11 w-full border-0 border-b border-hairline bg-transparent px-0 text-sm text-foreground placeholder:text-warm-taupe/70 focus:border-foreground focus:outline-none"
                    />
                    {fieldErrors.city ? (
                      <p className="mt-1 text-xs text-[#8B261D]">
                        {fieldErrors.city}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label className="block text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                      State *
                    </label>
                    <input
                      type="text"
                      disabled={isSubmitting}
                      value={address.state}
                      onChange={(e) =>
                        updateAddressField("state", e.target.value)
                      }
                      placeholder="Maharashtra"
                      className="mt-1.5 h-11 w-full border-0 border-b border-hairline bg-transparent px-0 text-sm text-foreground placeholder:text-warm-taupe/70 focus:border-foreground focus:outline-none"
                    />
                    {fieldErrors.state ? (
                      <p className="mt-1 text-xs text-[#8B261D]">
                        {fieldErrors.state}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label className="block text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                      PIN Code *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      disabled={isSubmitting}
                      value={address.pinCode}
                      onChange={(e) =>
                        updateAddressField("pinCode", e.target.value)
                      }
                      placeholder="400001"
                      className="mt-1.5 h-11 w-full border-0 border-b border-hairline bg-transparent px-0 text-sm text-foreground placeholder:text-warm-taupe/70 focus:border-foreground focus:outline-none"
                    />
                    {fieldErrors.pinCode ? (
                      <p className="mt-1 text-xs text-[#8B261D]">
                        {fieldErrors.pinCode}
                      </p>
                    ) : null}
                  </div>
                </div>

                <label className="mt-6 flex items-center gap-2.5 text-xs text-muted-brown">
                  <input
                    type="checkbox"
                    disabled={isSubmitting}
                    checked={saveAddress}
                    onChange={(e) => setSaveAddress(e.target.checked)}
                    className="h-4 w-4 accent-foreground"
                  />
                  Save this address to my ATELIER profile for future orders
                </label>
              </section>

              {/* 2. Delivery Method */}
              <section className="border border-hairline bg-surface/35 p-6 sm:p-8">
                <h2 className="font-serif text-2xl font-normal text-foreground">
                  2. Delivery Method
                </h2>
                <div className="mt-5 flex items-center justify-between border border-foreground bg-background px-5 py-4">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {summaryState.data.deliveryMethod.label}
                    </p>
                    <p className="mt-1 text-xs text-muted-brown">
                      Estimated arrival:{" "}
                      {summaryState.data.deliveryMethod.estimatedDelivery}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-foreground">
                    {summaryState.data.shippingCharge === 0
                      ? "Complimentary"
                      : formatPrice(summaryState.data.shippingCharge)}
                  </span>
                </div>
              </section>

              {/* 3. Payment Method */}
              <section className="border border-hairline bg-surface/35 p-6 sm:p-8">
                <h2 className="font-serif text-2xl font-normal text-foreground">
                  3. Payment Method
                </h2>

                <div className="mt-5 space-y-3">
                  {PAYMENT_OPTIONS.map((option) => {
                    const selected = paymentMethod === option.id;
                    return (
                      <label
                        key={option.id}
                        className={`flex cursor-pointer items-start gap-4 border px-5 py-4 transition-colors ${
                          selected
                            ? "border-foreground bg-background"
                            : "border-hairline bg-transparent hover:border-foreground/50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="paymentMethod"
                          value={option.id}
                          disabled={isSubmitting}
                          checked={selected}
                          onChange={() => setPaymentMethod(option.id)}
                          className="mt-1 h-4 w-4 accent-foreground"
                        />
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            {option.title}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-brown">
                            {option.subtitle}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Right Column: Order Summary */}
            <aside className="lg:col-span-5">
              <div className="sticky top-8 border border-hairline bg-surface/55 p-6 sm:p-8">
                <h2 className="font-serif text-2xl font-normal text-foreground">
                  Order Summary
                </h2>

                <ul className="mt-6 divide-y divide-hairline border-y border-hairline">
                  {summaryState.data.cart.items.map((item) => {
                    const product = item.product;
                    const thumb = product?.images[0]?.secure_url;
                    return (
                      <li key={item.id} className="flex gap-4 py-4">
                        <div className="relative h-20 w-16 shrink-0 overflow-hidden bg-surface">
                          {thumb ? (
                            <Image
                              src={thumb}
                              alt={product?.name ?? "Product"}
                              fill
                              sizes="64px"
                              className="object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <p className="truncate font-serif text-base text-foreground">
                              {product?.name ?? "Piece"}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-brown">
                              {[
                                item.color,
                                item.size,
                                `Qty ${item.quantity}`,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="text-warm-taupe">
                              {formatPrice(item.unitPrice)} each
                            </span>
                            <span className="font-medium text-foreground">
                              {formatPrice(item.lineTotal)}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <dl className="mt-6 space-y-3 border-b border-hairline pb-5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-brown">Subtotal</dt>
                    <dd className="font-medium text-foreground">
                      {formatPrice(summaryState.data.subtotal)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-brown">Shipping</dt>
                    <dd className="text-foreground">
                      {summaryState.data.shippingCharge === 0
                        ? "Complimentary"
                        : formatPrice(summaryState.data.shippingCharge)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 flex items-baseline justify-between">
                  <span className="text-xs font-medium uppercase tracking-[0.2em] text-muted-brown">
                    Total Payable
                  </span>
                  <span className="font-serif text-2xl text-foreground">
                    {formatPrice(summaryState.data.total)}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="mt-8 h-12 w-full bg-foreground px-6 text-[11px] font-medium uppercase tracking-[0.24em] text-background transition-colors hover:bg-muted-brown disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting
                    ? paymentMethod === "cod"
                      ? "Placing Order..."
                      : "Processing Payment..."
                    : paymentMethod === "cod"
                      ? "Place Order"
                      : `Pay ${formatPrice(summaryState.data.total)}`}
                </button>

                <p className="mt-4 text-center text-[11px] leading-relaxed text-warm-taupe">
                  All prices include applicable taxes. Complimentary insured
                  delivery on orders above{" "}
                  {formatPrice(summaryState.data.freeShippingThreshold)}.
                </p>
              </div>
            </aside>
          </form>
        )}
      </main>
    </div>
  );
}
