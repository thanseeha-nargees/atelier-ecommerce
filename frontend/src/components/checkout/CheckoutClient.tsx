"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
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
  badge: string;
  disabled?: boolean;
}> = [
  {
    id: "netbanking",
    title: "Net Banking",
    subtitle: "All major Indian banks via Razorpay",
    badge: "Direct",
  },
  {
    id: "upi",
    title: "UPI",
    subtitle: "Google Pay, PhonePe, Paytm, BHIM & all UPI apps via Razorpay",
    badge: "Unavailable",
    disabled: true,
  },
  {
    id: "credit_card",
    title: "Credit Card",
    subtitle: "Visa, Mastercard, RuPay & American Express via Razorpay",
    badge: "Unavailable",
    disabled: true,
  },
  {
    id: "debit_card",
    title: "Debit Card",
    subtitle: "All major domestic and international debit cards via Razorpay",
    badge: "Unavailable",
    disabled: true,
  },
  {
    id: "cod",
    title: "Cash on Delivery",
    subtitle: "Pay upon delivery at your doorstep",
    badge: "Unavailable",
    disabled: true,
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
  const [landmark, setLandmark] = useState("");
  const [saveAddress, setSaveAddress] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("netbanking");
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
    if (submitError) {
      setSubmitError(null);
    }
  }

  function validateAddress(): keyof AddressErrors | null {
    const errors: AddressErrors = {};

    if (!address.fullName.trim()) {
      errors.fullName = "Please enter your full name.";
    } else if (address.fullName.trim().length < 2) {
      errors.fullName = "Full name must be at least 2 characters.";
    }

    if (!address.email.trim()) {
      errors.email = "Please enter your email address.";
    } else if (!EMAIL_PATTERN.test(address.email.trim())) {
      errors.email = "Enter a valid email address.";
    }

    if (!address.phone.trim()) {
      errors.phone = "Please enter your phone number.";
    } else if (!INDIAN_PHONE_PATTERN.test(address.phone.trim())) {
      errors.phone = "Enter a valid 10-digit Indian mobile number.";
    }

    if (!address.houseApartment.trim()) {
      errors.houseApartment = "Please enter your house, flat, or building.";
    }
    if (!address.streetArea.trim()) {
      errors.streetArea = "Please enter your street or delivery area.";
    }
    if (!address.city.trim()) {
      errors.city = "Please enter your city.";
    } else if (address.city.trim().length < 2) {
      errors.city = "City must be at least 2 characters.";
    }
    if (!address.state.trim()) {
      errors.state = "Please enter your state.";
    } else if (address.state.trim().length < 2) {
      errors.state = "State must be at least 2 characters.";
    }

    if (!address.pinCode.trim()) {
      errors.pinCode = "Please enter your 6-digit PIN code.";
    } else if (!INDIAN_PIN_PATTERN.test(address.pinCode.trim())) {
      errors.pinCode = "Enter a valid 6-digit PIN code.";
    }

    setFieldErrors(errors);

    const orderedFields: Array<keyof AddressErrors> = [
      "fullName",
      "email",
      "phone",
      "houseApartment",
      "streetArea",
      "city",
      "state",
      "pinCode",
    ];
    return orderedFields.find((key) => Boolean(errors[key])) ?? null;
  }

  function focusInvalidField(field: keyof AddressErrors) {
    const fieldIdMap: Record<keyof AddressErrors, string> = {
      fullName: "checkout-fullName",
      email: "checkout-email",
      phone: "checkout-phone",
      houseApartment: "checkout-house",
      streetArea: "checkout-street",
      city: "checkout-city",
      state: "checkout-state",
      pinCode: "checkout-pin",
    };
    const element = document.getElementById(fieldIdMap[field]);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
      element.focus({ preventScroll: true });
    }
  }

  async function handlePlaceOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlightRef.current) return;

    setSubmitError(null);
    setPaymentStatusNote(null);

    if (!summaryState.data || summaryState.data.cart.items.length === 0) {
      setSubmitError("Your shopping bag is empty.");
      return;
    }

    const hasUnavailable = summaryState.data.cart.items.some(
      (item) => !item.isAvailable,
    );
    if (hasUnavailable) {
      setSubmitError(
        "One or more items in your bag are unavailable or exceed stock. Please review your shopping bag.",
      );
      return;
    }

    const firstInvalidField = validateAddress();
    if (firstInvalidField) {
      setSubmitError("Please fill in all required delivery details.");
      focusInvalidField(firstInvalidField);
      return;
    }

    const activePayment = PAYMENT_OPTIONS.find((opt) => opt.id === paymentMethod);
    if (!activePayment || activePayment.disabled) {
      setSubmitError("Please select an available payment method.");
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
      const trimmedLandmark = landmark.trim();
      const combinedStreetArea = trimmedLandmark
        ? `${address.streetArea.trim()}, ${trimmedLandmark}`
        : address.streetArea.trim();

      const normalizedAddress: ShippingAddress = {
        fullName: address.fullName.trim(),
        email: address.email.trim().toLowerCase(),
        phone: address.phone.trim(),
        houseApartment: address.houseApartment.trim(),
        streetArea: combinedStreetArea,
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
          color: "#3D0014",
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
    <div className="bg-[#FBF9F6] text-[#1B1C1A]">
      <div className="mx-auto max-w-7xl px-4 pb-28 pt-8 sm:px-6 lg:px-10 lg:pb-16 lg:pt-12">
        {!user ? (
          <div className="py-24 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#615E58]">
              Redirecting to Sign In...
            </p>
          </div>
        ) : !isCustomer ? (
          <div className="mx-auto max-w-lg border border-[#D8C4A8] bg-[#E8E2DA]/50 p-10 text-center">
            <h1 className="font-serif text-3xl text-[#1B1C1A]">
              Customer Account Required
            </h1>
            <p className="mt-3 text-sm text-[#615E58]">
              Please sign in with a customer account to complete checkout.
            </p>
            <Link
              href="/login?redirect=/checkout"
              className="mt-6 inline-block rounded-md bg-[#3D0014] px-7 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-white transition-colors hover:bg-[#5A1428]"
            >
              Customer Sign In
            </Link>
          </div>
        ) : (
          <>
            {/* Breadcrumb & Checkout Heading */}
            <nav
              aria-label="Breadcrumb"
              className="mb-6 flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#615E58]"
            >
              <Link href="/" className="transition-colors hover:text-[#3D0014]">
                Home
              </Link>
              <span>/</span>
              <Link
                href="/cart"
                className="transition-colors hover:text-[#3D0014]"
              >
                Shopping Bag
              </Link>
              <span>/</span>
              <span className="text-[#3D0014]">Checkout</span>
            </nav>

            <div className="border-b border-[#D8C4A8] pb-7">
              <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-[#5A1428]">
                ATELIER
              </p>
              <h1 className="mt-2 font-serif text-4xl font-normal tracking-tight text-[#1B1C1A] sm:text-5xl">
                SECURE CHECKOUT
              </h1>
              <p className="mt-2 text-sm text-[#615E58]">
                Complete your order with ATELIER.
              </p>
            </div>

            {!summaryState.loaded ? (
              <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-7">
                  <div className="h-72 w-full animate-pulse bg-[#E8E2DA]" />
                  <div className="h-52 w-full animate-pulse bg-[#E8E2DA]" />
                </div>
                <div className="h-96 w-full animate-pulse bg-[#E8E2DA] lg:col-span-5" />
              </div>
            ) : summaryState.error || !summaryState.data ? (
              <div className="mt-10 border border-[#D8C4A8] bg-[#E8E2DA]/50 px-6 py-16 text-center">
                <p className="text-sm text-[#615E58]">
                  {summaryState.error ?? "Unable to load checkout summary."}
                </p>
                <button
                  type="button"
                  onClick={() => setReloadTick((t) => t + 1)}
                  className="mt-6 rounded-md bg-[#3D0014] px-7 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-white transition-colors hover:bg-[#5A1428]"
                >
                  Try Again
                </button>
              </div>
            ) : summaryState.data.cart.items.length === 0 ? (
              <div className="mx-auto mt-12 max-w-xl border border-[#D8C4A8] bg-[#E8E2DA]/45 px-8 py-16 text-center">
                <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#5A1428]">
                  Empty Bag
                </p>
                <h2 className="mt-3 font-serif text-3xl font-normal text-[#1B1C1A]">
                  Your Shopping Bag is Empty
                </h2>
                <p className="mt-3 text-sm text-[#615E58]">
                  Add pieces to your bag before proceeding to checkout.
                </p>
                <Link
                  href="/products"
                  className="mt-8 inline-block rounded-md bg-[#3D0014] px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-[#5A1428]"
                >
                  Explore Collection
                </Link>
              </div>
            ) : (
              <form
                id="atelier-checkout-form"
                onSubmit={handlePlaceOrder}
                noValidate
                className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12"
              >
                {/* Left Column: Delivery Information & Payment Method */}
                <div className="space-y-8 lg:col-span-7">
                  {submitError ? (
                    <div
                      role="alert"
                      className="border border-[#3D0014]/35 bg-[#E8E2DA] px-5 py-3.5 text-xs leading-relaxed text-[#3D0014]"
                    >
                      {submitError}
                    </div>
                  ) : null}

                  {paymentStatusNote ? (
                    <div
                      role="status"
                      className="border border-[#D8C4A8] bg-[#E8E2DA]/60 px-5 py-3.5 text-xs uppercase tracking-[0.16em] text-[#3D0014]"
                    >
                      {paymentStatusNote}
                    </div>
                  ) : null}

                  {/* 1. Delivery Information & Address */}
                  <section className="border border-[#D8C4A8] bg-[#FFFFFF]/70 p-6 sm:p-8">
                    <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-[#5A1428]">
                      Step 01
                    </p>
                    <h2 className="mt-1.5 font-serif text-2xl font-normal text-[#1B1C1A]">
                      Delivery Information
                    </h2>

                    <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="checkout-fullName"
                          className="block text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]"
                        >
                          Full Name *
                        </label>
                        <input
                          id="checkout-fullName"
                          type="text"
                          disabled={isSubmitting}
                          value={address.fullName}
                          onChange={(e) =>
                            updateAddressField("fullName", e.target.value)
                          }
                          placeholder="Recipient full name"
                          aria-invalid={Boolean(fieldErrors.fullName)}
                          className={`mt-1.5 h-11 w-full border-0 border-b bg-transparent px-0 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 focus:outline-none ${
                            fieldErrors.fullName
                              ? "border-[#9E1C36] focus:border-[#9E1C36]"
                              : "border-[#D8C4A8] focus:border-[#3D0014]"
                          }`}
                        />
                        {fieldErrors.fullName ? (
                          <p className="mt-1 text-xs text-[#3D0014]">
                            {fieldErrors.fullName}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-email"
                          className="block text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]"
                        >
                          Email Address *
                        </label>
                        <input
                          id="checkout-email"
                          type="email"
                          disabled={isSubmitting}
                          value={address.email}
                          onChange={(e) =>
                            updateAddressField("email", e.target.value)
                          }
                          placeholder="you@example.com"
                          aria-invalid={Boolean(fieldErrors.email)}
                          className={`mt-1.5 h-11 w-full border-0 border-b bg-transparent px-0 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 focus:outline-none ${
                            fieldErrors.email
                              ? "border-[#9E1C36] focus:border-[#9E1C36]"
                              : "border-[#D8C4A8] focus:border-[#3D0014]"
                          }`}
                        />
                        {fieldErrors.email ? (
                          <p className="mt-1 text-xs text-[#3D0014]">
                            {fieldErrors.email}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-phone"
                          className="block text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]"
                        >
                          Phone Number *
                        </label>
                        <input
                          id="checkout-phone"
                          type="tel"
                          disabled={isSubmitting}
                          value={address.phone}
                          onChange={(e) =>
                            updateAddressField("phone", e.target.value)
                          }
                          placeholder="10-digit Indian mobile number"
                          aria-invalid={Boolean(fieldErrors.phone)}
                          className={`mt-1.5 h-11 w-full border-0 border-b bg-transparent px-0 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 focus:outline-none ${
                            fieldErrors.phone
                              ? "border-[#9E1C36] focus:border-[#9E1C36]"
                              : "border-[#D8C4A8] focus:border-[#3D0014]"
                          }`}
                        />
                        {fieldErrors.phone ? (
                          <p className="mt-1 text-xs text-[#3D0014]">
                            {fieldErrors.phone}
                          </p>
                        ) : null}
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="checkout-house"
                          className="block text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]"
                        >
                          House / Flat / Building *
                        </label>
                        <input
                          id="checkout-house"
                          type="text"
                          disabled={isSubmitting}
                          value={address.houseApartment}
                          onChange={(e) =>
                            updateAddressField("houseApartment", e.target.value)
                          }
                          placeholder="Flat, Suite, House No., Building"
                          aria-invalid={Boolean(fieldErrors.houseApartment)}
                          className={`mt-1.5 h-11 w-full border-0 border-b bg-transparent px-0 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 focus:outline-none ${
                            fieldErrors.houseApartment
                              ? "border-[#9E1C36] focus:border-[#9E1C36]"
                              : "border-[#D8C4A8] focus:border-[#3D0014]"
                          }`}
                        />
                        {fieldErrors.houseApartment ? (
                          <p className="mt-1 text-xs text-[#3D0014]">
                            {fieldErrors.houseApartment}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-street"
                          className="block text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]"
                        >
                          Street / Area *
                        </label>
                        <input
                          id="checkout-street"
                          type="text"
                          disabled={isSubmitting}
                          value={address.streetArea}
                          onChange={(e) =>
                            updateAddressField("streetArea", e.target.value)
                          }
                          placeholder="Street, Locality, Sector"
                          aria-invalid={Boolean(fieldErrors.streetArea)}
                          className={`mt-1.5 h-11 w-full border-0 border-b bg-transparent px-0 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 focus:outline-none ${
                            fieldErrors.streetArea
                              ? "border-[#9E1C36] focus:border-[#9E1C36]"
                              : "border-[#D8C4A8] focus:border-[#3D0014]"
                          }`}
                        />
                        {fieldErrors.streetArea ? (
                          <p className="mt-1 text-xs text-[#3D0014]">
                            {fieldErrors.streetArea}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-landmark"
                          className="block text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]"
                        >
                          Landmark (Optional)
                        </label>
                        <input
                          id="checkout-landmark"
                          type="text"
                          disabled={isSubmitting}
                          value={landmark}
                          onChange={(e) => setLandmark(e.target.value)}
                          placeholder="Near park, apartment gate, etc."
                          className="mt-1.5 h-11 w-full border-0 border-b border-[#D8C4A8] bg-transparent px-0 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 focus:border-[#3D0014] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-city"
                          className="block text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]"
                        >
                          City *
                        </label>
                        <input
                          id="checkout-city"
                          type="text"
                          disabled={isSubmitting}
                          value={address.city}
                          onChange={(e) =>
                            updateAddressField("city", e.target.value)
                          }
                          placeholder="Mumbai"
                          aria-invalid={Boolean(fieldErrors.city)}
                          className={`mt-1.5 h-11 w-full border-0 border-b bg-transparent px-0 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 focus:outline-none ${
                            fieldErrors.city
                              ? "border-[#9E1C36] focus:border-[#9E1C36]"
                              : "border-[#D8C4A8] focus:border-[#3D0014]"
                          }`}
                        />
                        {fieldErrors.city ? (
                          <p className="mt-1 text-xs text-[#3D0014]">
                            {fieldErrors.city}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-state"
                          className="block text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]"
                        >
                          State *
                        </label>
                        <input
                          id="checkout-state"
                          type="text"
                          disabled={isSubmitting}
                          value={address.state}
                          onChange={(e) =>
                            updateAddressField("state", e.target.value)
                          }
                          placeholder="Maharashtra"
                          aria-invalid={Boolean(fieldErrors.state)}
                          className={`mt-1.5 h-11 w-full border-0 border-b bg-transparent px-0 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 focus:outline-none ${
                            fieldErrors.state
                              ? "border-[#9E1C36] focus:border-[#9E1C36]"
                              : "border-[#D8C4A8] focus:border-[#3D0014]"
                          }`}
                        />
                        {fieldErrors.state ? (
                          <p className="mt-1 text-xs text-[#3D0014]">
                            {fieldErrors.state}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-pin"
                          className="block text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]"
                        >
                          PIN Code *
                        </label>
                        <input
                          id="checkout-pin"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          disabled={isSubmitting}
                          value={address.pinCode}
                          onChange={(e) =>
                            updateAddressField("pinCode", e.target.value)
                          }
                          placeholder="400001"
                          aria-invalid={Boolean(fieldErrors.pinCode)}
                          className={`mt-1.5 h-11 w-full border-0 border-b bg-transparent px-0 text-sm text-[#1B1C1A] placeholder:text-[#615E58]/70 focus:outline-none ${
                            fieldErrors.pinCode
                              ? "border-[#9E1C36] focus:border-[#9E1C36]"
                              : "border-[#D8C4A8] focus:border-[#3D0014]"
                          }`}
                        />
                        {fieldErrors.pinCode ? (
                          <p className="mt-1 text-xs text-[#3D0014]">
                            {fieldErrors.pinCode}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-country"
                          className="block text-[10px] font-medium uppercase tracking-[0.2em] text-[#615E58]"
                        >
                          Country
                        </label>
                        <input
                          id="checkout-country"
                          type="text"
                          readOnly
                          value="India"
                          className="mt-1.5 h-11 w-full border-0 border-b border-[#D8C4A8] bg-transparent px-0 text-sm text-[#615E58] focus:outline-none"
                        />
                      </div>
                    </div>

                    <label className="mt-6 inline-flex cursor-pointer items-center gap-2.5 text-xs text-[#615E58]">
                      <input
                        type="checkbox"
                        checked={saveAddress}
                        onChange={(e) => setSaveAddress(e.target.checked)}
                        className="h-4 w-4 accent-[#3D0014]"
                      />
                      <span>Save this address to my ATELIER profile</span>
                    </label>
                  </section>

                  {/* 2. Delivery Method (Backend Standard) */}
                  <section className="border border-[#D8C4A8] bg-[#FFFFFF]/70 p-6 sm:p-8">
                    <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-[#5A1428]">
                      Step 02
                    </p>
                    <h2 className="mt-1.5 font-serif text-2xl font-normal text-[#1B1C1A]">
                      Delivery Method
                    </h2>
                    <div className="mt-5 flex items-center justify-between border border-[#3D0014] bg-[#E8E2DA]/45 px-5 py-4">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#3D0014]">
                          {summaryState.data.deliveryMethod.label}
                        </p>
                        <p className="mt-1 text-xs text-[#615E58]">
                          Estimated delivery:{" "}
                          {summaryState.data.deliveryMethod.estimatedDelivery}
                        </p>
                      </div>
                      <span className="font-serif text-lg text-[#1B1C1A]">
                        {summaryState.data.shippingCharge === 0
                          ? "₹0"
                          : formatPrice(summaryState.data.shippingCharge)}
                      </span>
                    </div>
                  </section>

                  {/* 3. Payment Method */}
                  <section className="border border-[#D8C4A8] bg-[#FFFFFF]/70 p-6 sm:p-8">
                    <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-[#5A1428]">
                      Step 03
                    </p>
                    <h2 className="mt-1.5 font-serif text-2xl font-normal text-[#1B1C1A]">
                      Payment Method
                    </h2>
                    <p className="mt-1.5 text-xs text-[#615E58]">
                      Online payments are processed securely via Razorpay. No card
                      details are stored on ATELIER.
                    </p>

                    <div className="mt-5 space-y-3">
                      {PAYMENT_OPTIONS.map((option) => {
                        const isDisabled = Boolean(option.disabled);
                        const selected = !isDisabled && paymentMethod === option.id;
                        return (
                          <label
                            key={option.id}
                            aria-disabled={isDisabled}
                            className={`flex items-center justify-between gap-4 border px-4 py-4 transition-colors ${
                              isDisabled
                                ? "cursor-not-allowed border-[#D8C4A8] bg-[#FBF9F6] opacity-50"
                                : selected
                                  ? "cursor-pointer border-[#3D0014] bg-[#E8E2DA]/60"
                                  : "cursor-pointer border-[#D8C4A8] bg-[#FBF9F6] hover:border-[#5A1428]"
                            }`}
                          >
                            <div className="flex items-start gap-3.5">
                              <input
                                type="radio"
                                name="paymentMethod"
                                value={option.id}
                                checked={selected}
                                disabled={isSubmitting || isDisabled}
                                onChange={() => {
                                  if (!isDisabled) setPaymentMethod(option.id);
                                }}
                                className={`mt-0.5 h-4 w-4 accent-[#3D0014] ${
                                  isDisabled ? "cursor-not-allowed" : ""
                                }`}
                              />
                              <div>
                                <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#1B1C1A]">
                                  {option.title}
                                </p>
                                <p className="mt-1 text-xs text-[#615E58]">
                                  {option.subtitle}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.18em] ${
                                selected
                                  ? "bg-[#3D0014] text-white"
                                  : "bg-[#E8E2DA] text-[#5A1428]"
                              }`}
                            >
                              {option.badge}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </section>
                </div>

                {/* Right Column: Dynamic Order Summary */}
                <aside className="lg:col-span-5">
                  <div className="border border-[#D8C4A8] bg-[#E8E2DA]/55 p-6 sm:p-8 lg:sticky lg:top-28">
                    <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-[#5A1428]">
                      Review
                    </p>
                    <h2 className="mt-1.5 font-serif text-2xl font-normal text-[#1B1C1A]">
                      Order Summary
                    </h2>

                    {/* Complimentary Shipping Progress */}
                    {(() => {
                      const threshold = summaryState.data.freeShippingThreshold;
                      const sub = summaryState.data.subtotal;
                      const remaining = Math.max(0, Number((threshold - sub).toFixed(2)));
                      const pct = Math.min(100, Math.round((sub / threshold) * 100));
                      return (
                        <div className="mt-5 border border-[#D8C4A8] bg-[#FBF9F6] p-3.5">
                          <p className="text-[11px] leading-relaxed text-[#1B1C1A]">
                            {remaining === 0 ? (
                              <span className="font-medium text-[#3D0014]">
                                Complimentary delivery unlocked.
                              </span>
                            ) : (
                              <>
                                Add{" "}
                                <span className="font-medium text-[#3D0014]">
                                  {formatPrice(remaining)}
                                </span>{" "}
                                more for complimentary shipping (₹5,000+).
                              </>
                            )}
                          </p>
                          <div className="mt-2 h-1 w-full overflow-hidden bg-[#E8E2DA]">
                            <div
                              className="h-full bg-[#3D0014] transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    {/* Cart Line Items */}
                    <div className="mt-6 max-h-[340px] divide-y divide-[#D8C4A8] overflow-y-auto border-y border-[#D8C4A8]">
                      {summaryState.data.cart.items.map((item) => {
                        const product = item.product;
                        const colorImg =
                          item.color && product
                            ? product.images.find(
                                (img) =>
                                  img.color?.trim().toLowerCase() ===
                                  item.color!.trim().toLowerCase(),
                              )
                            : undefined;
                        const thumb =
                          colorImg?.secure_url ??
                          product?.images[0]?.secure_url;

                        return (
                          <div key={item.id} className="flex gap-3.5 py-4">
                            <div className="relative h-20 w-16 shrink-0 overflow-hidden border border-[#D8C4A8]/70 bg-[#FBF9F6]">
                              {thumb ? (
                                <Image
                                  src={thumb}
                                  alt={product?.name ?? "Product image"}
                                  fill
                                  sizes="64px"
                                  className="object-cover"
                                />
                              ) : null}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="truncate font-serif text-sm text-[#1B1C1A]">
                                {product?.name ?? "Unavailable Product"}
                              </p>
                              <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-[#615E58]">
                                {item.color ? <span>{item.color}</span> : null}
                                {item.size ? <span>Size {item.size}</span> : null}
                                <span>Qty {item.quantity}</span>
                                <span>{formatPrice(item.unitPrice)} each</span>
                              </div>
                              {!item.isAvailable ? (
                                <p className="mt-1 text-[11px] font-medium text-[#3D0014]">
                                  Unavailable / exceeds stock
                                </p>
                              ) : null}
                            </div>

                            <p className="shrink-0 text-xs font-medium text-[#1B1C1A]">
                              {formatPrice(item.lineTotal)}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {/* Totals */}
                    <dl className="mt-5 space-y-2.5 border-b border-[#D8C4A8] pb-5 text-sm">
                      <div className="flex justify-between">
                        <dt className="text-[#615E58]">Subtotal</dt>
                        <dd className="font-medium text-[#1B1C1A]">
                          {formatPrice(summaryState.data.subtotal)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[#615E58]">Shipping</dt>
                        <dd className="font-medium text-[#1B1C1A]">
                          {summaryState.data.shippingCharge === 0
                            ? "₹0 (Complimentary)"
                            : formatPrice(summaryState.data.shippingCharge)}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-5 flex items-baseline justify-between">
                      <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#615E58]">
                        Final Total
                      </span>
                      <span className="font-serif text-2xl font-normal text-[#3D0014]">
                        {formatPrice(summaryState.data.total)}
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="mt-7 w-full rounded-md bg-[#3D0014] px-6 py-4 text-[11px] font-medium uppercase tracking-[0.24em] text-[#FFFFFF] transition-colors hover:bg-[#5A1428] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isSubmitting
                        ? "Processing..."
                        : paymentMethod === "cod"
                          ? "Place COD Order"
                          : "Place Order & Pay"}
                    </button>

                    <Link
                      href="/cart"
                      className="mt-4 block text-center text-[11px] font-medium uppercase tracking-[0.2em] text-[#5A1428] underline decoration-[#D8C4A8] underline-offset-4 transition-colors hover:text-[#3D0014]"
                    >
                      ← Return to Shopping Bag
                    </Link>
                  </div>
                </aside>
              </form>
            )}
          </>
        )}
      </div>

      {/* Mobile Sticky Bottom Place Order Bar */}
      {isCustomer &&
      summaryState.loaded &&
      summaryState.data &&
      summaryState.data.cart.items.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#D8C4A8] bg-[#FBF9F6]/95 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#615E58]">
                Final Total
              </p>
              <p className="font-serif text-lg font-medium text-[#3D0014]">
                {formatPrice(summaryState.data.total)}
              </p>
            </div>
            <button
              type="submit"
              form="atelier-checkout-form"
              disabled={isSubmitting}
              className="shrink-0 rounded-md bg-[#3D0014] px-6 py-3 text-[10px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-[#5A1428] disabled:opacity-60"
            >
              {isSubmitting
                ? "Processing..."
                : paymentMethod === "cod"
                  ? "Place COD Order"
                  : "Place Order"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
