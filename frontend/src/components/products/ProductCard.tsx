"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addToCart } from "@/lib/api/cart";
import { getCustomerSession } from "@/lib/auth/storage";
import { formatPrice, getDiscountPercentage } from "@/lib/format";
import type { Product } from "@/types/product";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const router = useRouter();
  const [isAdding, setIsAdding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const primaryImage = product.images[0];
  const discountPercent = getDiscountPercentage(
    product.price,
    product.discountPrice,
  );
  const hasDiscount =
    discountPercent !== null && product.discountPrice !== undefined;
  const detailHref = `/products/${encodeURIComponent(product.slug)}`;
  const isOutOfStock = product.stock <= 0;

  async function handleAddToCart() {
    const session = getCustomerSession();
    const defaultColor = product.colors[0]?.name;
    const defaultSize = product.sizes[0];

    if (!session) {
      const query = new URLSearchParams({
        pendingAction: "cart",
        productId: product._id,
        qty: "1",
      });
      if (defaultColor) query.set("color", defaultColor);
      if (defaultSize) query.set("size", defaultSize);

      const returnUrl = `/products/${encodeURIComponent(product.slug)}?${query.toString()}`;
      router.push(`/login?redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }

    setIsAdding(true);
    setFeedback(null);

    try {
      await addToCart(session.token, {
        productId: product._id,
        quantity: 1,
        color: defaultColor,
        size: defaultSize,
      });
      setFeedback("Added to Bag");
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : "Unable to add");
    } finally {
      setIsAdding(false);
    }
  }

  return (
    <article className="group flex flex-col">
      <Link href={detailHref} className="block">
        <div className="relative aspect-[4/5] w-full overflow-hidden bg-surface">
          {primaryImage?.secure_url ? (
            <Image
              src={primaryImage.secure_url}
              alt={primaryImage.alt || product.name}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
          ) : null}

          {hasDiscount ? (
            <span className="absolute left-3 top-3 bg-foreground px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-background">
              -{discountPercent}%
            </span>
          ) : null}
        </div>

        <div className="mt-4 flex flex-col gap-1.5">
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
            {product.brand
              ? `${product.brand} · ${product.category}`
              : product.category}
          </p>
          <h2 className="font-serif text-xl font-normal leading-snug text-foreground transition-colors group-hover:text-muted-brown">
            {product.name}
          </h2>

          <div className="flex items-baseline gap-2.5 pt-0.5 text-sm">
            {hasDiscount ? (
              <>
                <span className="font-medium text-foreground">
                  {formatPrice(product.discountPrice!)}
                </span>
                <span className="text-warm-taupe line-through">
                  {formatPrice(product.price)}
                </span>
              </>
            ) : (
              <span className="font-medium text-foreground">
                {formatPrice(product.price)}
              </span>
            )}
          </div>
        </div>
      </Link>

      <div className="mt-4 pt-1">
        <button
          type="button"
          disabled={isOutOfStock || isAdding}
          onClick={handleAddToCart}
          className="w-full border border-hairline bg-transparent px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.22em] text-foreground transition-colors hover:border-foreground hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isOutOfStock
            ? "Out of Stock"
            : isAdding
              ? "Adding..."
              : feedback ?? "Add to Cart"}
        </button>
      </div>
    </article>
  );
}
