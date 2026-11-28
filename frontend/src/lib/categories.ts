export interface AtelierCategory {
  name: string;
  slug: string;
  tagline: string;
  image: string;
  alt: string;
}

export const ATELIER_CATEGORIES: readonly AtelierCategory[] = [
  {
    name: "Clothing",
    slug: "clothing",
    tagline: "Architectural tailoring in natural wool, silk, and linen.",
    image: "/images/cat-clothing.jpg",
    alt: "Tailored camel wool coat and ivory silk blouse in soft studio light",
  },
  {
    name: "Watches",
    slug: "watches",
    tagline: "Understated horology crafted for quiet precision.",
    image: "/images/cat-watches.jpg",
    alt: "Minimalist dress wristwatch with espresso leather strap on travertine",
  },
  {
    name: "Footwear",
    slug: "footwear",
    tagline: "Supple calfskin loafers and hand-finished silhouettes.",
    image: "/images/cat-footwear.jpg",
    alt: "Minimalist espresso leather loafers and cream suede mules on limestone",
  },
  {
    name: "Home & Living",
    slug: "home-living",
    tagline: "Tactile ceramics, stone vessels, and woven textiles.",
    image: "/images/cat-home-living.jpg",
    alt: "Ribbed ceramic vase, travertine tray, and oatmeal linen throw in sunlight",
  },
  {
    name: "Beauty Products",
    slug: "beauty-products",
    tagline: "Botanical formulations housed in apothecary glass.",
    image: "/images/cat-beauty.jpg",
    alt: "Amber glass botanical serum bottles and stone jar on warm beige marble",
  },
  {
    name: "Bags",
    slug: "bags",
    tagline: "Structured leather carryalls designed to age with grace.",
    image: "/images/cat-bags.jpg",
    alt: "Structured cognac calfskin leather tote bag on a warm travertine plinth",
  },
] as const;
