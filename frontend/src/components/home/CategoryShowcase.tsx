import Image from "next/image";
import { ATELIER_CATEGORIES } from "@/lib/categories";

export function CategoryShowcase() {
  return (
    <section id="categories" className="border-b border-hairline py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="flex flex-col justify-between gap-6 border-b border-hairline pb-8 md:flex-row md:items-end">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-warm-taupe">
              The Departments
            </p>
            <h2 className="mt-3 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
              Curated Across Six Disciplines
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-muted-brown">
            Explore each department of the house, defined by natural fibers,
            honest hardware, and measured proportions.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {ATELIER_CATEGORIES.map((category, index) => (
            <article
              key={category.slug}
              id={`category-${category.slug}`}
              className={`group flex flex-col ${
                index === 0 ? "sm:col-span-2 lg:col-span-2" : ""
              }`}
            >
              <a href={`#category-${category.slug}`} className="block">
                <div
                  className={`relative w-full overflow-hidden bg-surface ${
                    index === 0 ? "aspect-[16/10]" : "aspect-[4/5]"
                  }`}
                >
                  <Image
                    src={category.image}
                    alt={category.alt}
                    fill
                    sizes={
                      index === 0
                        ? "(max-width: 1024px) 100vw, 66vw"
                        : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    }
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div className="mt-5 flex items-baseline justify-between gap-4">
                  <h3 className="font-serif text-2xl font-normal text-foreground">
                    {category.name}
                  </h3>
                  <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-warm-taupe transition-colors group-hover:text-foreground">
                    Explore
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-brown">
                  {category.tagline}
                </p>
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
