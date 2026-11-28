import Image from "next/image";
import Link from "next/link";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-hairline bg-burgundy-deep text-white">
      <div className="relative min-h-screen w-full">
        <Image
          src="/images/hero-atelier.jpg"
          alt="ATELIER minimalist sunlit studio with tailored ivory linen coat and travertine plinth"
          fill
          preload
          sizes="100vw"
          className="object-cover object-center"
        />

        {/* Editorial Burgundy & Charcoal Scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#3D0014]/90 via-[#3D0014]/60 to-[#1B1C1A]/25"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#3D0014]/70 via-transparent to-transparent lg:hidden"
        />

        <div className="relative z-10 mx-auto flex min-h-screen max-w-7xl items-center px-6 pb-20 pt-32 sm:pb-24 sm:pt-36 lg:px-10 lg:pb-28 lg:pt-40">
          <div className="max-w-xl">
            <p className="text-[11px] font-medium uppercase tracking-[0.3em] text-[#D8C4A8]">
              ATELIER · Curated House Edit
            </p>
            <h1 className="mt-5 font-serif text-4xl font-normal leading-[1.06] tracking-tight text-[#FBF9F6] sm:text-5xl lg:text-[64px]">
              The Art of{" "}
              <span className="italic text-[#D8C4A8]">Everyday</span> Living
            </h1>
            <p className="mt-6 max-w-md text-sm leading-7 text-[#FBF9F6]/85 sm:text-base">
              Explore tailored clothing, watches, footwear, bags, botanical
              beauty, and objects for home &amp; living—curated in a warm,
              unhurried aesthetic.
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-4 sm:gap-6">
              <Link
                href="/products"
                className="inline-flex items-center justify-center rounded-full border border-[#FAF6F0] bg-[#FAF6F0] px-[42px] py-4 text-[11px] font-medium uppercase tracking-[0.22em] text-[#1C1215] transition-colors duration-300 hover:border-[#D8C4A8] hover:bg-[#D8C4A8]"
              >
                Explore Collection
              </Link>
              <a
                href="#brand-story"
                className="inline-flex items-center justify-center rounded-full border border-white/40 bg-transparent px-[42px] py-4 text-[11px] font-medium uppercase tracking-[0.22em] text-[#FAF6F0] transition-colors duration-300 hover:border-[#FAF6F0] hover:bg-white/10"
              >
                Discover ATELIER
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
