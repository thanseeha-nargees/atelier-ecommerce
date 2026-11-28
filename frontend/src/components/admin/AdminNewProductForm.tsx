"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import {
  buildSpecificationsRecord,
  type ColorDraft,
  HEX_COLOR_PATTERN,
  type ImagePreviewItem,
  MAX_PRODUCT_IMAGES,
  parseSizesInput,
  type SpecDraft,
  validateNewImageFiles,
} from "@/lib/admin/productFormHelpers";
import { createAdminProduct } from "@/lib/api/adminProducts";
import { clearAuthSession, getAccessToken } from "@/lib/auth/storage";
import { PRODUCT_CATEGORIES, type ProductCategory } from "@/types/product";
import { AdminShell } from "./AdminShell";

export function AdminNewProductForm() {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ProductCategory>("Clothing");
  const [brand, setBrand] = useState("");
  const [price, setPrice] = useState("");
  const [discountPrice, setDiscountPrice] = useState("");
  const [stock, setStock] = useState("0");
  const [isActive, setIsActive] = useState(true);
  const [sizesInput, setSizesInput] = useState("");
  const [colors, setColors] = useState<ColorDraft[]>([]);
  const [specs, setSpecs] = useState<SpecDraft[]>([]);
  const [images, setImages] = useState<ImagePreviewItem[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [successProductSlug, setSuccessProductSlug] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      for (const item of images) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [images]);

  function handleFileChange(filesList: FileList | null) {
    if (!filesList || filesList.length === 0) return;
    const files = Array.from(filesList);
    const validationError = validateNewImageFiles(files, images.length);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    const nextItems: ImagePreviewItem[] = files.map((file) => ({
      id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
      file,
      previewUrl: URL.createObjectURL(file),
      alt: name.trim() || file.name.replace(/\.[^.]+$/, ""),
      color: "",
    }));
    setImages((prev) => [...prev, ...nextItems]);
  }

  function handleRemoveImage(id: string) {
    setImages((prev) => {
      const target = prev.find((img) => img.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((img) => img.id !== id);
    });
  }

  function resetForm() {
    for (const img of images) {
      URL.revokeObjectURL(img.previewUrl);
    }
    setName("");
    setDescription("");
    setCategory("Clothing");
    setBrand("");
    setPrice("");
    setDiscountPrice("");
    setStock("0");
    setIsActive(true);
    setSizesInput("");
    setColors([]);
    setSpecs([]);
    setImages([]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessProductSlug(null);

    const parsedPrice = Number(price);
    const parsedDiscount =
      discountPrice.trim() !== "" ? Number(discountPrice) : undefined;
    const parsedStock = Number(stock);

    if (!name.trim()) {
      setError("Product name is required.");
      return;
    }
    if (!description.trim()) {
      setError("Product description is required.");
      return;
    }
    if (price.trim() === "" || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setError("A valid non-negative price is required.");
      return;
    }
    if (
      parsedDiscount !== undefined &&
      (Number.isNaN(parsedDiscount) || parsedDiscount < 0 || parsedDiscount > parsedPrice)
    ) {
      setError("Discount price must be between 0 and the regular price.");
      return;
    }
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setError("Stock must be a non-negative whole number.");
      return;
    }
    if (images.length === 0) {
      setError("Please upload at least one product image.");
      return;
    }

    for (const color of colors) {
      if (!color.name.trim() || !HEX_COLOR_PATTERN.test(color.hex.trim())) {
        setError("Each colour must have a name and valid hex code (e.g. #161412).");
        return;
      }
    }

    const token = getAccessToken();
    if (!token) {
      clearAuthSession();
      setError("Your admin session has expired. Please sign in again.");
      return;
    }

    const formData = new FormData();
    formData.append("name", name.trim());
    formData.append("description", description.trim());
    formData.append("category", category);
    if (brand.trim()) {
      formData.append("brand", brand.trim());
    }
    formData.append("price", String(parsedPrice));
    if (parsedDiscount !== undefined) {
      formData.append("discountPrice", String(parsedDiscount));
    }
    formData.append("stock", String(parsedStock));
    formData.append("isActive", String(isActive));
    formData.append(
      "colors",
      JSON.stringify(colors.map((c) => ({ name: c.name.trim(), hex: c.hex.trim() }))),
    );
    formData.append("sizes", JSON.stringify(parseSizesInput(sizesInput)));
    formData.append("specifications", JSON.stringify(buildSpecificationsRecord(specs)));
    formData.append(
      "imageAlts",
      JSON.stringify(images.map((img) => img.alt.trim() || name.trim())),
    );
    formData.append(
      "imageColors",
      JSON.stringify(images.map((img) => img.color.trim())),
    );

    for (const item of images) {
      formData.append("images", item.file);
    }

    setIsSubmitting(true);
    try {
      const created = await createAdminProduct(formData, token);
      setSuccessProductSlug(created.slug);
      resetForm();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to create product.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AdminShell
      title="Add Product"
      subtitle="Publish a new piece to the ATELIER catalog with Cloudinary imagery."
    >
      <form onSubmit={handleSubmit} noValidate className="mx-auto max-w-4xl space-y-8">
        {successProductSlug ? (
          <div className="flex flex-col justify-between gap-4 border border-hairline bg-surface p-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-warm-taupe">
                Published
              </p>
              <p className="mt-1 text-sm text-foreground">
                Product created and uploaded to Cloudinary successfully.
              </p>
            </div>
            <div className="flex gap-3">
              <Link
                href="/admin/products"
                className="rounded-md bg-foreground px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.2em] text-background"
              >
                View Products
              </Link>
            </div>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="border border-foreground/30 bg-surface px-4 py-3 text-xs leading-relaxed text-foreground"
          >
            {error}
          </div>
        ) : null}

        {/* Core Details */}
        <section className="border border-hairline bg-surface/40 p-6 sm:p-8">
          <h2 className="font-serif text-2xl font-normal text-foreground">
            Core Details
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Product Name *
              </label>
              <input
                type="text"
                required
                disabled={isSubmitting}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Tailored Cashmere Overcoat"
                className="mt-2 w-full border border-hairline bg-background px-4 py-3 text-sm text-foreground placeholder:text-warm-taupe focus:border-foreground focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Category *
              </label>
              <select
                value={category}
                disabled={isSubmitting}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
                className="mt-2 w-full border border-hairline bg-background px-4 py-3 text-sm text-foreground focus:border-foreground focus:outline-none"
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Brand (Optional)
              </label>
              <input
                type="text"
                disabled={isSubmitting}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="ATELIER"
                className="mt-2 w-full border border-hairline bg-background px-4 py-3 text-sm text-foreground placeholder:text-warm-taupe focus:border-foreground focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Price (INR ₹) *
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                disabled={isSubmitting}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                className="mt-2 w-full border border-hairline bg-background px-4 py-3 text-sm text-foreground focus:border-foreground focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Discount Price (INR ₹, Optional)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                disabled={isSubmitting}
                value={discountPrice}
                onChange={(e) => setDiscountPrice(e.target.value)}
                placeholder="0.00"
                className="mt-2 w-full border border-hairline bg-background px-4 py-3 text-sm text-foreground focus:border-foreground focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Stock Quantity *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                disabled={isSubmitting}
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="mt-2 w-full border border-hairline bg-background px-4 py-3 text-sm text-foreground focus:border-foreground focus:outline-none"
              />
            </div>

            <div className="flex items-end pb-3">
              <label className="flex items-center gap-2.5 text-sm text-foreground">
                <input
                  type="checkbox"
                  disabled={isSubmitting}
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-foreground"
                />
                Publish as Active on Storefront
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Description *
              </label>
              <textarea
                rows={4}
                required
                disabled={isSubmitting}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe craftsmanship, materials, and silhouette..."
                className="mt-2 w-full border border-hairline bg-background px-4 py-3 text-sm text-foreground placeholder:text-warm-taupe focus:border-foreground focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Variants & Specifications */}
        <section className="border border-hairline bg-surface/40 p-6 sm:p-8">
          <h2 className="font-serif text-2xl font-normal text-foreground">
            Variants & Specifications
          </h2>

          <div className="mt-6 space-y-6">
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Sizes (comma-separated)
              </label>
              <input
                type="text"
                disabled={isSubmitting}
                value={sizesInput}
                onChange={(e) => setSizesInput(e.target.value)}
                placeholder="e.g. XS, S, M, L or 40, 41, 42"
                className="mt-2 w-full border border-hairline bg-background px-4 py-3 text-sm text-foreground placeholder:text-warm-taupe focus:border-foreground focus:outline-none"
              />
            </div>

            {/* Colours */}
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                  Colours
                </span>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() =>
                    setColors((prev) => [...prev, { name: "", hex: "#161412" }])
                  }
                  className="text-[11px] font-medium uppercase tracking-[0.16em] text-foreground underline underline-offset-4"
                >
                  + Add Colour
                </button>
              </div>
              {colors.length > 0 ? (
                <div className="mt-3 space-y-2.5">
                  {colors.map((color, index) => (
                    <div key={index} className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        placeholder="Colour name (e.g. Espresso)"
                        value={color.name}
                        onChange={(e) =>
                          setColors((prev) =>
                            prev.map((c, i) =>
                              i === index ? { ...c, name: e.target.value } : c,
                            ),
                          )
                        }
                        className="min-w-[180px] flex-1 border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground"
                      />
                      <input
                        type="color"
                        value={
                          HEX_COLOR_PATTERN.test(color.hex) ? color.hex : "#161412"
                        }
                        onChange={(e) =>
                          setColors((prev) =>
                            prev.map((c, i) =>
                              i === index ? { ...c, hex: e.target.value } : c,
                            ),
                          )
                        }
                        aria-label="Pick colour"
                        className="h-10 w-12 cursor-pointer border border-hairline bg-background p-1"
                      />
                      <input
                        type="text"
                        placeholder="#161412"
                        value={color.hex}
                        onChange={(e) =>
                          setColors((prev) =>
                            prev.map((c, i) =>
                              i === index ? { ...c, hex: e.target.value } : c,
                            ),
                          )
                        }
                        className="w-28 border border-hairline bg-background px-3 py-2.5 text-sm text-foreground"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setColors((prev) => prev.filter((_, i) => i !== index))
                        }
                        className="border border-hairline px-3 py-2.5 text-xs text-muted-brown hover:border-foreground hover:text-foreground"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Specifications */}
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                  Specifications
                </span>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() =>
                    setSpecs((prev) => [...prev, { key: "", value: "" }])
                  }
                  className="text-[11px] font-medium uppercase tracking-[0.16em] text-foreground underline underline-offset-4"
                >
                  + Add Specification
                </button>
              </div>
              {specs.length > 0 ? (
                <div className="mt-3 space-y-2.5">
                  {specs.map((spec, index) => (
                    <div key={index} className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        placeholder="Attribute (e.g. Material)"
                        value={spec.key}
                        onChange={(e) =>
                          setSpecs((prev) =>
                            prev.map((s, i) =>
                              i === index ? { ...s, key: e.target.value } : s,
                            ),
                          )
                        }
                        className="min-w-[160px] flex-1 border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground"
                      />
                      <input
                        type="text"
                        placeholder="Detail (e.g. Italian Virgin Wool)"
                        value={spec.value}
                        onChange={(e) =>
                          setSpecs((prev) =>
                            prev.map((s, i) =>
                              i === index ? { ...s, value: e.target.value } : s,
                            ),
                          )
                        }
                        className="min-w-[180px] flex-1 border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSpecs((prev) => prev.filter((_, i) => i !== index))
                        }
                        className="border border-hairline px-3 py-2.5 text-xs text-muted-brown hover:border-foreground hover:text-foreground"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {/* Product Images */}
        <section className="border border-hairline bg-surface/40 p-6 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-serif text-2xl font-normal text-foreground">
                Product Images *
              </h2>
              <p className="mt-1 text-xs text-muted-brown">
                Upload up to {MAX_PRODUCT_IMAGES} images (JPEG, PNG, WebP, AVIF · max 5 MB each).
              </p>
            </div>
            <span className="text-xs uppercase tracking-[0.18em] text-warm-taupe">
              {images.length}/{MAX_PRODUCT_IMAGES} selected
            </span>
          </div>

          <input
            type="file"
            multiple
            disabled={isSubmitting || images.length >= MAX_PRODUCT_IMAGES}
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={(e) => {
              handleFileChange(e.target.files);
              e.target.value = "";
            }}
            className="mt-5 block w-full text-xs text-muted-brown file:mr-4 file:border file:border-hairline file:bg-background file:px-5 file:py-2.5 file:text-[11px] file:font-medium file:uppercase file:tracking-[0.18em] file:text-foreground hover:file:border-foreground"
          />

          {images.length > 0 ? (
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {images.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col border border-hairline bg-background p-2"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden bg-surface">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={item.alt}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <input
                    type="text"
                    value={item.alt}
                    disabled={isSubmitting}
                    onChange={(e) =>
                      setImages((prev) =>
                        prev.map((img) =>
                          img.id === item.id ? { ...img, alt: e.target.value } : img,
                        ),
                      )
                    }
                    placeholder="Alt text"
                    className="mt-2 border border-hairline bg-background px-2 py-1 text-xs text-foreground focus:border-foreground focus:outline-none"
                  />
                  {colors.some((c) => c.name.trim()) ? (
                    <select
                      value={item.color}
                      disabled={isSubmitting}
                      aria-label="Assign image colour"
                      onChange={(e) =>
                        setImages((prev) =>
                          prev.map((img) =>
                            img.id === item.id
                              ? { ...img, color: e.target.value }
                              : img,
                          ),
                        )
                      }
                      className="mt-1.5 border border-hairline bg-background px-2 py-1 text-xs text-foreground focus:border-foreground focus:outline-none"
                    >
                      <option value="">All / General</option>
                      {colors
                        .filter((c) => c.name.trim())
                        .map((c, cIdx) => (
                          <option key={`${c.name}-${cIdx}`} value={c.name.trim()}>
                            {c.name.trim()}
                          </option>
                        ))}
                    </select>
                  ) : null}
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleRemoveImage(item.id)}
                    className="mt-2 rounded-md border border-hairline py-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-brown hover:border-foreground hover:text-foreground"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {/* Actions */}
        <div className="flex items-center justify-end gap-4">
          <Link
            href="/admin/products"
            className="rounded-md border border-hairline px-6 py-3 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-brown hover:border-foreground hover:text-foreground"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-md bg-foreground px-8 py-3 text-[11px] font-medium uppercase tracking-[0.24em] text-background transition-colors hover:bg-muted-brown disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Uploading & Creating..." : "Create Product"}
          </button>
        </div>
      </form>
    </AdminShell>
  );
}
