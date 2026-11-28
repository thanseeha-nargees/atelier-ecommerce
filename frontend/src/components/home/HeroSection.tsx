import Image from "next/image";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-hairline">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-6 py-16 lg:grid-cols-12 lg:gap-16 lg:px-10 lg:py-24">
        {/* Editorial Copy */}
        <div className="lg:col-span-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
            Autumn / Winter House Edit
          </p>
          <h1 className="mt-5 font-serif text-4xl font-normal leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            Quiet Forms,{" "}
            <span className="italic text-muted-brown">Enduring</span> Craft.
          </h1>
          <p className="mt-6 max-w-md text-sm leading-7 text-muted-brown sm:text-base">
            ATELIER brings together tailored apparel, horology, leather goods,
            and tactile objects for daily living — curated with restraint and
            lasting materiality.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-6">
            <a
              href="#categories"
              className="inline-flex items-center justify-center bg-foreground px-8 py-3.5 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown"
            >
              Shop Now
            </a>
            <a
              href="#brand-story"
              className="text-[11px] font-medium uppercase tracking-[0.22em] text-foreground underline decoration-hairline underline-offset-8 transition-colors hover:text-muted-brown hover:decoration-muted-brown"
            >
              The House Story
            </a>
          </div>
        </div>

        {/* Hero Visual */}
        <div className="lg:col-span-7">
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-surface">
            <Image
              src="/images/hero-atelier.jpg"
              alt="ATELIER minimalist sunlit studio with tailored ivory linen coat and travertine plinth"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 58vw"
              className="object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
