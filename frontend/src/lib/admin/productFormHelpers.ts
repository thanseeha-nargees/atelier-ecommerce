export interface ColorDraft {
  name: string;
  hex: string;
}

export interface SpecDraft {
  key: string;
  value: string;
}

export interface ImagePreviewItem {
  id: string;
  file: File;
  previewUrl: string;
  alt: string;
  color: string;
}

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PRODUCT_IMAGES = 8;
export const HEX_COLOR_PATTERN = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

export function validateNewImageFiles(
  files: File[],
  existingCount: number,
): string | null {
  if (existingCount + files.length > MAX_PRODUCT_IMAGES) {
    return `A maximum of ${MAX_PRODUCT_IMAGES} images is allowed per product.`;
  }

  for (const file of files) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      return `Unsupported image type for "${file.name}". Allowed: JPEG, PNG, WebP, AVIF.`;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return `"${file.name}" exceeds the 5 MB image size limit.`;
    }
  }

  return null;
}

export function parseSizesInput(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function buildSpecificationsRecord(
  rows: SpecDraft[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const row of rows) {
    const key = row.key.trim();
    const value = row.value.trim();
    if (key && value) {
      result[key] = value;
    }
  }
  return result;
}

export function specificationsToDrafts(
  specs?: Record<string, string | number | boolean>,
): SpecDraft[] {
  if (!specs) return [];
  return Object.entries(specs).map(([key, value]) => ({
    key,
    value: String(value),
  }));
}
