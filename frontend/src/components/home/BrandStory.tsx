import Image from "next/image";
import Link from "next/link";

export function BrandStory() {
  return (
    <section id="brand-story" className="border-b border-hairline bg-background py-20 lg:py-28">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-6 lg:grid-cols-12 lg:gap-16 lg:px-10">
        <div className="lg:col-span-6">
          <div className="relative aspect-[4/3] w-full overflow-hidden border border-hairline bg-surface">
            <Image
              src="/images/brand-story.jpg"
              alt="ATELIER sunlit studio interior with oak table and linen textiles"
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        </div>

        <div className="lg:col-span-6">
          <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-burgundy">
            About ATELIER
          </p>
          <h2 className="mt-4 font-serif text-3xl font-normal leading-tight tracking-tight text-foreground sm:text-4xl">
            A Considered Destination for{" "}
            <span className="italic text-burgundy">Fashion &amp; Living</span>
          </h2>
          <p className="mt-6 text-sm leading-7 text-muted-brown sm:text-base">
            ATELIER brings together a cohesive edit of wardrobe essentials,
            timepieces, footwear, bags, skincare, and home living pieces in one
            calm, modern storefront.
          </p>
          <p className="mt-4 text-sm leading-7 text-muted-brown sm:text-base">
            Each department is organized around clean silhouettes, warm natural
            tones, and effortless discovery—so finding pieces for your wardrobe
            or home feels deliberate from start to finish.
          </p>

          <dl className="mt-10 grid grid-cols-3 gap-6 border-t border-hairline pt-8">
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                Departments
              </dt>
              <dd className="mt-1.5 font-serif text-2xl text-burgundy">06</dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                Dispatch
              </dt>
              <dd className="mt-1.5 font-serif text-2xl text-foreground">3–5 Days</dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                Invoices
              </dt>
              <dd className="mt-1.5 font-serif text-2xl text-foreground">Instant PDF</dd>
            </div>
          </dl>

          <div className="mt-8">
            <Link
              href="/products"
              className="inline-flex items-center rounded-md border border-burgundy bg-burgundy px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-white transition-colors hover:bg-burgundy-deep"
            >
              Shop the Collection
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
