"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addToCart } from "@/lib/api/cart";
import { getCustomerSession } from "@/lib/auth/storage";
import { formatPrice, getDiscountPercentage } from "@/lib/format";
import { useCanHover } from "@/lib/hooks/useCanHover";
import type { Product } from "@/types/product";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const canHover = useCanHover();
  const [isHovered, setIsHovered] = useState(false);
  const [hasHovered, setHasHovered] = useState(false);
  const [selectedSize, setSelectedSize] = useState<string | undefined>(
    product.sizes[0],
  );
  const [isAdding, setIsAdding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const primaryImage = product.images[0];
  const secondaryImage = product.images[1];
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
    const defaultSize = selectedSize ?? product.sizes[0];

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

  const enableHoverMotion = canHover && !prefersReducedMotion;

  return (
    <motion.article
      initial={
        prefersReducedMotion ? false : { opacity: 0, y: 22, scale: 0.96 }
      }
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: "some" }}
      whileHover={enableHoverMotion ? { y: -5 } : undefined}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="group flex flex-col"
    >
      <div
        onMouseEnter={
          canHover
            ? () => {
                setIsHovered(true);
                setHasHovered(true);
              }
            : undefined
        }
        onMouseLeave={canHover ? () => setIsHovered(false) : undefined}
        className="relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-surface"
      >
        <Link href={detailHref} className="relative block h-full w-full">
          {primaryImage?.secure_url ? (
            <motion.div
              initial={prefersReducedMotion ? false : { scale: 1.05 }}
              whileInView={{ scale: 1 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="relative h-full w-full"
            >
              <Image
                src={primaryImage.secure_url}
                alt={primaryImage.alt || product.name}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                className={`object-cover transition-[transform,opacity] duration-700 ease-out ${
                  canHover && secondaryImage?.secure_url
                    ? "opacity-100 group-hover:scale-105 group-hover:opacity-0"
                    : canHover
                      ? "group-hover:scale-105"
                      : ""
                }`}
              />
            </motion.div>
          ) : null}
          {canHover && hasHovered && secondaryImage?.secure_url ? (
            <Image
              src={secondaryImage.secure_url}
              alt={secondaryImage.alt || `${product.name} alternate view`}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              className="object-cover opacity-0 transition-[transform,opacity] duration-700 ease-out group-hover:scale-105 group-hover:opacity-100"
            />
          ) : null}
        </Link>

        {hasDiscount ? (
          <span className="absolute left-3 top-3 bg-foreground px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-background">
            -{discountPercent}%
          </span>
        ) : null}

        <AnimatePresence>
          {canHover && isHovered && product.sizes.length > 0 ? (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { y: "100%" }}
              animate={{ y: 0, opacity: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { y: "100%" }}
              transition={{
                duration: prefersReducedMotion ? 0.1 : 0.3,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="absolute inset-x-0 bottom-0 z-10 border-t border-[#D8C4A8]/70 bg-[#FAF6F0]/95 px-2.5 py-2 backdrop-blur-sm"
            >
              <div className="flex flex-wrap items-center justify-center gap-1">
                {product.sizes.slice(0, 5).map((size) => {
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setSelectedSize(size);
                      }}
                      className={`rounded px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] transition-colors ${
                        active
                          ? "bg-[#3D0014] text-[#FBF9F6]"
                          : "text-[#4A2531] hover:bg-[#E8E2DA]"
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <Link href={detailHref} className="mt-4 flex flex-col gap-1.5">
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
      </Link>

      <div className="mt-4 pt-1">
        <button
          type="button"
          disabled={isOutOfStock || isAdding}
          onClick={handleAddToCart}
          className="w-full rounded-md border border-hairline bg-transparent px-4 py-2.5 text-[10px] font-medium uppercase tracking-[0.22em] text-foreground transition-colors hover:border-foreground hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isOutOfStock
            ? "Out of Stock"
            : isAdding
              ? "Adding..."
              : feedback ?? "Add to Cart"}
        </button>
      </div>
    </motion.article>
  );
}
