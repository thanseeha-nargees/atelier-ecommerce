import type { Metadata } from "next";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const metadata: Metadata = {
  title: "Forgot Password — ATELIER",
  description: "Request a secure password reset link for your ATELIER account.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthSplitLayout
      imageSrc="/images/cat-clothing.jpg"
      imageAlt="ATELIER tailored camel wool coat and ivory silk blouse editorial"
      imageEyebrow="ATELIER · Account Recovery"
      imageCaption="Timeless silhouettes, curated for your wardrobe and living."
      eyebrow="Reset Request"
      heading="Forgot Password"
      subheading="Enter your registered email address and we will send you a single-use link to reset your password."
    >
      <ForgotPasswordForm />
    </AuthSplitLayout>
  );
}
