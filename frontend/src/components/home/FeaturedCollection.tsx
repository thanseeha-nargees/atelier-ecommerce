const EDITORIAL_PILLARS = [
  {
    number: "01",
    title: "The Tailored Wardrobe",
    discipline: "Clothing & Footwear",
    summary:
      "Unstructured coats, fluid silk shirting, and hand-lasted calfskin silhouettes designed to transition effortlessly from studio to evening.",
  },
  {
    number: "02",
    title: "Objects of Permanence",
    discipline: "Watches & Bags",
    summary:
      "Timepieces, vegetable-tanned carryalls, and sculptural accents engineered for longevity and daily patina.",
  },
  {
    number: "03",
    title: "Sanctuary & Ritual",
    discipline: "Home & Living · Beauty Products",
    summary:
      "Carved travertine, raw stoneware, and cold-pressed botanical formulations that bring calm intentionality to private spaces.",
  },
] as const;

export function FeaturedCollection() {
  return (
    <section id="featured-collection" className="border-b border-hairline bg-surface py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
            Featured Collection
          </p>
          <h2 className="mt-3 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
            The Seasonal Study in Materiality
          </h2>
          <p className="mt-4 text-sm leading-7 text-muted-brown">
            Each seasonal edit at ATELIER is composed around three foundational
            expressions of craft — uniting wardrobe, personal objects, and home.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-8 md:grid-cols-3">
          {EDITORIAL_PILLARS.map((pillar) => (
            <div
              key={pillar.number}
              className="flex flex-col justify-between border border-hairline bg-background p-8 lg:p-10"
            >
              <div>
                <span className="font-serif text-sm italic text-warm-taupe">
                  {pillar.number}
                </span>
                <p className="mt-5 text-[10px] font-medium uppercase tracking-[0.22em] text-muted-brown">
                  {pillar.discipline}
                </p>
                <h3 className="mt-2 font-serif text-2xl font-normal text-foreground">
                  {pillar.title}
                </h3>
                <p className="mt-4 text-sm leading-7 text-muted-brown">
                  {pillar.summary}
                </p>
              </div>
              <div className="mt-8 border-t border-hairline pt-5">
                <a
                  href="#categories"
                  className="text-[11px] font-medium uppercase tracking-[0.2em] text-foreground transition-colors hover:text-muted-brown"
                >
                  View Department →
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
