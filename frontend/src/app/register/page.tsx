import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { CustomerRegisterForm } from "@/components/auth/CustomerRegisterForm";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";

export const metadata: Metadata = {
  title: "Create Account — ATELIER",
  description: "Register for an ATELIER customer account.",
};

export default function CustomerRegisterPage() {
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#FBF9F6] text-[#1B1C1A]">
      <Header />

      <main className="flex flex-1 items-center py-6 sm:py-8 lg:py-10">
        <div className="mx-auto grid w-full max-w-[1350px] grid-cols-1 items-center gap-8 px-6 lg:grid-cols-12 lg:gap-14 lg:px-10">
          {/* Editorial Visual Column */}
          <div className="flex justify-center lg:col-span-5 lg:justify-end">
            <div className="relative h-44 w-full overflow-hidden bg-[#E8E2DA] sm:h-52 lg:h-[430px] lg:w-[430px]">
              <Image
                src="/images/cat-bags.jpg"
                alt="ATELIER structured cognac leather tote bag on travertine plinth"
                fill
                preload
                sizes="(max-width: 1024px) 100vw, 430px"
                className="object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#3D0014]/65 via-[#3D0014]/15 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-[#FFFFFF]">
                <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#D8C4A8]">
                  ATELIER · House Membership
                </p>
                <p className="mt-1 max-w-xs font-serif text-base font-normal italic leading-snug sm:text-lg">
                  Crafted with restraint, designed to endure for decades.
                </p>
              </div>
            </div>
          </div>

          {/* Registration Form Column */}
          <div className="flex justify-center lg:col-span-7 lg:justify-start">
            <div className="w-full max-w-[440px]">
              <div className="flex items-center justify-between">
                <span className="font-serif text-[15px] tracking-[0.22em] text-[#3D0014]">
                  ATELIER
                </span>
                <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#615E58]">
                  New Member
                </span>
              </div>

              <h1 className="mt-2.5 font-serif text-[34px] font-normal leading-[1.12] tracking-tight text-[#1B1C1A] sm:text-[38px]">
                Create Account
              </h1>
              <p className="mt-2 text-[15px] leading-[1.55] text-[#615E58]">
                Join ATELIER to curate your wishlist, save your shopping bag, and
                enjoy a seamless client experience.
              </p>

              <Suspense
                fallback={
                  <div className="mt-5 h-72 w-full animate-pulse bg-[#E8E2DA]" />
                }
              >
                <CustomerRegisterForm />
              </Suspense>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
