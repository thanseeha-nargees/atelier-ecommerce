"use client";

import Image from "next/image";
import { type FormEvent, useEffect, useState } from "react";
import {
  buildSpecificationsRecord,
  type ColorDraft,
  HEX_COLOR_PATTERN,
  type ImagePreviewItem,
  parseSizesInput,
  type SpecDraft,
  specificationsToDrafts,
  validateNewImageFiles,
} from "@/lib/admin/productFormHelpers";
import { updateAdminProduct } from "@/lib/api/adminProducts";
import { clearAuthSession, getAccessToken } from "@/lib/auth/storage";
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
} from "@/types/product";

interface EditProductModalProps {
  product: Product;
  onClose: () => void;
  onUpdated: (updated: Product) => void;
}

export function EditProductModal({
  product,
  onClose,
  onUpdated,
}: EditProductModalProps) {
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.description);
  const [category, setCategory] = useState<ProductCategory>(product.category);
  const [brand, setBrand] = useState(product.brand ?? "");
  const [price, setPrice] = useState(String(product.price));
  const [discountPrice, setDiscountPrice] = useState(
    product.discountPrice !== undefined ? String(product.discountPrice) : "",
  );
  const [stock, setStock] = useState(String(product.stock));
  const [isActive, setIsActive] = useState(product.isActive);
  const [sizesInput, setSizesInput] = useState(product.sizes.join(", "));
  const [colors, setColors] = useState<ColorDraft[]>(product.colors);
  const [specs, setSpecs] = useState<SpecDraft[]>(
    specificationsToDrafts(product.specifications),
  );
  const [removedPublicIds, setRemovedPublicIds] = useState<string[]>([]);
  const [existingImageColors, setExistingImageColors] = useState<
    Record<string, string>
  >(() =>
    Object.fromEntries(
      product.images.map((img) => [img.public_id, img.color ?? ""]),
    ),
  );
  const [newImages, setNewImages] = useState<ImagePreviewItem[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      for (const item of newImages) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [newImages]);

  const keptExistingImages = product.images.filter(
    (img) => !removedPublicIds.includes(img.public_id),
  );
  const totalImagesRemaining = keptExistingImages.length + newImages.length;

  function handleFileSelection(filesList: FileList | null) {
    if (!filesList || filesList.length === 0) return;
    const files = Array.from(filesList);
    const validationError = validateNewImageFiles(files, totalImagesRemaining);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    const items: ImagePreviewItem[] = files.map((file) => ({
      id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
      file,
      previewUrl: URL.createObjectURL(file),
      alt: name.trim() || product.name,
      color: "",
    }));
    setNewImages((prev) => [...prev, ...items]);
  }

  function handleRemoveNewImage(id: string) {
    setNewImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsedPrice = Number(price);
    const parsedDiscount =
      discountPrice.trim() !== "" ? Number(discountPrice) : undefined;
    const parsedStock = Number(stock);

    if (!name.trim()) {
      setError("Product name is required.");
      return;
    }
    if (!description.trim()) {
      setError("Description is required.");
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setError("Price must be zero or greater.");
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
    if (totalImagesRemaining === 0) {
      setError("A product must keep at least one image.");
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

    if (removedPublicIds.length > 0) {
      formData.append("removeImagePublicIds", JSON.stringify(removedPublicIds));
    }

    formData.append("existingImageColors", JSON.stringify(existingImageColors));

    if (newImages.length > 0) {
      formData.append(
        "imageAlts",
        JSON.stringify(newImages.map((img) => img.alt.trim() || name.trim())),
      );
      formData.append(
        "imageColors",
        JSON.stringify(newImages.map((img) => img.color.trim())),
      );
      for (const item of newImages) {
        formData.append("images", item.file);
      }
    }

    setIsSubmitting(true);
    try {
      const updated = await updateAdminProduct(product._id, formData, token);
      onUpdated(updated);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Unable to update product.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-product-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto border border-hairline bg-background p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-5">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-warm-taupe">
              Edit Product
            </p>
            <h2
              id="edit-product-title"
              className="mt-1 font-serif text-2xl font-normal text-foreground sm:text-3xl"
            >
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="border border-hairline px-3 py-1.5 text-xs uppercase tracking-[0.16em] text-muted-brown hover:border-foreground hover:text-foreground"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {error ? (
            <div
              role="alert"
              className="border border-foreground/30 bg-surface px-4 py-3 text-xs text-foreground"
            >
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-foreground focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
                className="mt-1.5 w-full border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-foreground focus:outline-none"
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
                Brand
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="mt-1.5 w-full border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-foreground focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Stock *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="mt-1.5 w-full border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-foreground focus:outline-none"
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
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1.5 w-full border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-foreground focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Discount Price (INR ₹)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={discountPrice}
                onChange={(e) => setDiscountPrice(e.target.value)}
                className="mt-1.5 w-full border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-foreground focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
              Description *
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-foreground focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
              Sizes (comma-separated)
            </label>
            <input
              type="text"
              value={sizesInput}
              onChange={(e) => setSizesInput(e.target.value)}
              placeholder="S, M, L, XL"
              className="mt-1.5 w-full border border-hairline bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-foreground focus:outline-none"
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
                onClick={() =>
                  setColors((prev) => [...prev, { name: "", hex: "#161412" }])
                }
                className="text-[11px] font-medium uppercase tracking-[0.16em] text-foreground underline underline-offset-4"
              >
                + Add Colour
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {colors.map((color, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Colour name"
                    value={color.name}
                    onChange={(e) =>
                      setColors((prev) =>
                        prev.map((c, i) =>
                          i === index ? { ...c, name: e.target.value } : c,
                        ),
                      )
                    }
                    className="flex-1 border border-hairline bg-background px-3 py-2 text-sm text-foreground"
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
                    className="w-28 border border-hairline bg-background px-3 py-2 text-sm text-foreground"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setColors((prev) => prev.filter((_, i) => i !== index))
                    }
                    className="border border-hairline px-3 py-2 text-xs text-muted-brown hover:text-foreground"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Specifications */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
                Specifications
              </span>
              <button
                type="button"
                onClick={() =>
                  setSpecs((prev) => [...prev, { key: "", value: "" }])
                }
                className="text-[11px] font-medium uppercase tracking-[0.16em] text-foreground underline underline-offset-4"
              >
                + Add Specification
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {specs.map((spec, index) => (
                <div key={index} className="flex items-center gap-2">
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
                    className="flex-1 border border-hairline bg-background px-3 py-2 text-sm text-foreground"
                  />
                  <input
                    type="text"
                    placeholder="Value (e.g. 100% Cashmere)"
                    value={spec.value}
                    onChange={(e) =>
                      setSpecs((prev) =>
                        prev.map((s, i) =>
                          i === index ? { ...s, value: e.target.value } : s,
                        ),
                      )
                    }
                    className="flex-1 border border-hairline bg-background px-3 py-2 text-sm text-foreground"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSpecs((prev) => prev.filter((_, i) => i !== index))
                    }
                    className="border border-hairline px-3 py-2 text-xs text-muted-brown hover:text-foreground"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Existing & New Images */}
          <div>
            <span className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-brown">
              Product Images ({totalImagesRemaining}/8)
            </span>

            {keptExistingImages.length > 0 ? (
              <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
                {keptExistingImages.map((img) => (
                  <div key={img.public_id} className="border border-hairline p-1.5">
                    <div className="relative aspect-[4/5] w-full overflow-hidden bg-surface">
                      <Image
                        src={img.secure_url}
                        alt={img.alt || product.name}
                        fill
                        sizes="120px"
                        className="object-cover"
                      />
                    </div>
                    {colors.some((c) => c.name.trim()) ? (
                      <select
                        value={existingImageColors[img.public_id] ?? ""}
                        aria-label="Assign image colour"
                        onChange={(e) =>
                          setExistingImageColors((prev) => ({
                            ...prev,
                            [img.public_id]: e.target.value,
                          }))
                        }
                        className="mt-1.5 w-full border border-hairline bg-background px-1.5 py-1 text-[11px] text-foreground focus:border-foreground focus:outline-none"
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
                      onClick={() =>
                        setRemovedPublicIds((prev) => [...prev, img.public_id])
                      }
                      className="mt-1.5 w-full border border-hairline py-1 text-[10px] uppercase tracking-[0.16em] text-muted-brown hover:border-foreground hover:text-foreground"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            {newImages.length > 0 ? (
              <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
                {newImages.map((item) => (
                  <div key={item.id} className="border border-hairline p-1.5">
                    <div className="relative aspect-[4/5] w-full overflow-hidden bg-surface">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.previewUrl}
                        alt={item.alt}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    {colors.some((c) => c.name.trim()) ? (
                      <select
                        value={item.color}
                        aria-label="Assign new image colour"
                        onChange={(e) =>
                          setNewImages((prev) =>
                            prev.map((img) =>
                              img.id === item.id
                                ? { ...img, color: e.target.value }
                                : img,
                            ),
                          )
                        }
                        className="mt-1.5 w-full border border-hairline bg-background px-1.5 py-1 text-[11px] text-foreground focus:border-foreground focus:outline-none"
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
                      onClick={() => handleRemoveNewImage(item.id)}
                      className="mt-1.5 w-full border border-hairline py-1 text-[10px] uppercase tracking-[0.16em] text-muted-brown hover:border-foreground hover:text-foreground"
                    >
                      Remove New
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={(e) => {
                handleFileSelection(e.target.files);
                e.target.value = "";
              }}
              className="mt-3 block w-full text-xs text-muted-brown file:mr-4 file:border file:border-hairline file:bg-surface file:px-4 file:py-2 file:text-[11px] file:uppercase file:tracking-[0.16em] file:text-foreground hover:file:border-foreground"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-foreground">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-foreground"
            />
            Active on Storefront
          </label>

          <div className="flex justify-end gap-3 border-t border-hairline pt-5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-md border border-hairline px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-brown hover:border-foreground hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-md bg-foreground px-6 py-2.5 text-[11px] font-medium uppercase tracking-[0.22em] text-background transition-colors hover:bg-muted-brown disabled:opacity-60"
            >
              {isSubmitting ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
