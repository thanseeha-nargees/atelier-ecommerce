import type { Metadata } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import { Suspense } from "react";
import { ShoppingAssistantWidget } from "@/components/assistant/ShoppingAssistantWidget";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
});

export const metadata: Metadata = {
  title: "ATELIER — Modern Luxury & Curated Living",
  description:
    "A curated house of timeless clothing, watches, footwear, home objects, beauty, and leather goods.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${plusJakarta.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground selection:bg-foreground selection:text-background">
        {children}
        <Suspense fallback={null}>
          <ShoppingAssistantWidget />
        </Suspense>
      </body>
    </html>
  );
}
