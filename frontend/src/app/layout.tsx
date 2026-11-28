import type { Metadata } from "next";
import { Bodoni_Moda, Plus_Jakarta_Sans } from "next/font/google";
import { Suspense } from "react";
import { ShoppingAssistantWidget } from "@/components/assistant/ShoppingAssistantWidget";
import "./globals.css";

const bodoniModa = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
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
      data-scroll-behavior="smooth"
      className={`${bodoniModa.variable} ${plusJakarta.variable} h-full`}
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
