import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { CustomerLoginForm } from "@/components/auth/CustomerLoginForm";

export const metadata: Metadata = {
  title: "Sign In — ATELIER",
  description: "Sign in to your ATELIER customer account.",
};

export default function CustomerLoginPage() {
  return (
    <AuthSplitLayout
      imageSrc="/images/cat-clothing.jpg"
      imageAlt="ATELIER tailored camel wool coat and ivory silk blouse editorial"
      imageEyebrow="ATELIER · Personal Account"
      imageCaption="Timeless silhouettes, curated for your wardrobe and living."
      eyebrow="Client Access"
      heading="Welcome Back"
      subheading="Sign in with your email and password to continue shopping, save pieces, and access your bag."
    >
      <Suspense
        fallback={
          <div className="mt-9 h-64 w-full animate-pulse bg-[#E8E2DA]" />
        }
      >
        <CustomerLoginForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
