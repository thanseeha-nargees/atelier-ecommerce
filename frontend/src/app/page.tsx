import { BrandStory } from "@/components/home/BrandStory";
import { HeroSection } from "@/components/home/HeroSection";
import { HomeCatalogShowcase } from "@/components/home/HomeCatalogShowcase";
import { HomeExperience } from "@/components/home/HomeExperience";
import { ShoppingBenefits } from "@/components/home/ShoppingBenefits";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";

export default function HomePage() {
  return (
    <HomeExperience
      header={<Header overlay />}
      hero={<HeroSection />}
      footer={<Footer />}
    >
      <HomeCatalogShowcase />
      <BrandStory />
      <ShoppingBenefits />
    </HomeExperience>
  );
}
