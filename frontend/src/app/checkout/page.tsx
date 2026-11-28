import type { Metadata } from "next";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";

export const metadata: Metadata = {
  title: "Checkout — ATELIER",
  description: "Complete your ATELIER order with insured delivery.",
};

export default function CheckoutPage() {
  return <CheckoutClient />;
}
