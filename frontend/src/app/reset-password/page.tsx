import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Reset Password — ATELIER",
  description: "Set a new password for your ATELIER customer account.",
};

export default function ResetPasswordPage() {
  return (
    <AuthSplitLayout
      imageSrc="/images/cat-clothing.jpg"
      imageAlt="ATELIER tailored camel wool coat and ivory silk blouse editorial"
      imageEyebrow="ATELIER · Account Security"
      imageCaption="Timeless silhouettes, curated for your wardrobe and living."
      eyebrow="New Password"
      heading="Reset Password"
      subheading="Choose a strong new password with at least 8 characters, including letters and numbers."
    >
      <Suspense
        fallback={
          <div className="mt-9 h-56 w-full animate-pulse bg-[#E8E2DA]" />
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
