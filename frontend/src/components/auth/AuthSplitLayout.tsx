import Image from "next/image";
import type { ReactNode } from "react";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";

interface AuthSplitLayoutProps {
  imageSrc: string;
  imageAlt: string;
  imageEyebrow: string;
  imageCaption: string;
  eyebrow: string;
  heading: string;
  subheading: string;
  children: ReactNode;
}

export function AuthSplitLayout({
  imageSrc,
  imageAlt,
  imageEyebrow,
  imageCaption,
  eyebrow,
  heading,
  subheading,
  children,
}: AuthSplitLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-background text-foreground">
      <Header />

      <main className="flex flex-1 items-center py-6 sm:py-8 lg:py-10">
        <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-8 px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          {/* Editorial Visual Column */}
          <div className="lg:col-span-6">
            <div className="relative h-44 w-full overflow-hidden bg-surface sm:h-52 lg:h-[450px]">
              <Image
                src={imageSrc}
                alt={imageAlt}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-foreground/55 via-foreground/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-background sm:p-6">
                <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-background/80">
                  {imageEyebrow}
                </p>
                <p className="mt-1.5 max-w-xs font-serif text-lg font-normal leading-snug italic sm:text-xl">
                  {imageCaption}
                </p>
              </div>
            </div>
          </div>

          {/* Minimalist Form Column */}
          <div className="lg:col-span-6 lg:pl-4 xl:pl-8">
            <div className="mx-auto w-full max-w-sm">
              <div className="flex items-center justify-between">
                <span className="font-serif text-xs tracking-[0.28em] text-foreground">
                  ATELIER
                </span>
                <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
                  {eyebrow}
                </span>
              </div>

              <h1 className="mt-3 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-[34px]">
                {heading}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-muted-brown sm:text-sm">
                {subheading}
              </p>

              {children}
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
