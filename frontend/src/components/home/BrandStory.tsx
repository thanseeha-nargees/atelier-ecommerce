import Image from "next/image";

export function BrandStory() {
  return (
    <section id="brand-story" className="border-b border-hairline py-20 lg:py-28">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-6 lg:grid-cols-12 lg:gap-16 lg:px-10">
        <div className="lg:col-span-6">
          <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface">
            <Image
              src="/images/brand-story.jpg"
              alt="ATELIER European design studio with limestone walls, oak worktable, and linen textiles"
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        </div>

        <div className="lg:col-span-6">
          <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
            The House Philosophy
          </p>
          <h2 className="mt-4 font-serif text-3xl font-normal leading-tight tracking-tight text-foreground sm:text-4xl">
            Designed to Outlast{" "}
            <span className="italic text-muted-brown">Seasonal Noise</span>
          </h2>
          <p className="mt-6 text-sm leading-7 text-muted-brown sm:text-base">
            Founded on the belief that everyday objects deserve architectural
            discipline, ATELIER partners with independent mills, horologists,
            leather artisans, and botanical formulators.
          </p>
          <p className="mt-4 text-sm leading-7 text-muted-brown sm:text-base">
            Every release is produced in measured quantities — prioritizing
            tactile integrity, repairability, and a quiet aesthetic that
            belongs in your life for decades.
          </p>

          <dl className="mt-10 grid grid-cols-3 gap-6 border-t border-hairline pt-8">
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                Departments
              </dt>
              <dd className="mt-1.5 font-serif text-2xl text-foreground">07</dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                Materials
              </dt>
              <dd className="mt-1.5 font-serif text-2xl text-foreground">Natural</dd>
            </div>
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                Production
              </dt>
              <dd className="mt-1.5 font-serif text-2xl text-foreground">Small Batch</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
