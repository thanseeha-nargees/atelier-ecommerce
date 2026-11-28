import { Readable } from "node:stream";
import { cloudinary } from "../config/cloudinary.js";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";
import type { CloudinaryImage } from "../models/schemas/image.schema.js";

export interface CloudinaryUploadOptions {
  folder?: string;
  publicId?: string;
}

/**
 * Streams an in-memory image buffer to Cloudinary and returns `{ secure_url, public_id }`.
 */
export async function uploadImageToCloudinary(
  buffer: Buffer,
  options: CloudinaryUploadOptions = {},
): Promise<CloudinaryImage> {
  const folder = options.folder
    ? `${env.cloudinary.uploadFolder}/${options.folder.replace(/^\/+|\/+$/g, "")}`
    : env.cloudinary.uploadFolder;

  return new Promise<CloudinaryImage>((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        public_id: options.publicId,
        resource_type: "image",
      },
      (error, result) => {
        if (error || !result) {
          reject(
            new AppError(
              error?.message ? `Cloudinary upload failed: ${error.message}` : "Cloudinary upload failed",
              502,
            ),
          );
          return;
        }

        resolve({
          secure_url: result.secure_url,
          public_id: result.public_id,
        });
      },
    );

    Readable.from(buffer).pipe(uploadStream);
  });
}

/**
 * Uploads multiple image buffers to Cloudinary.
 * If any upload fails, all images uploaded in this batch are deleted before throwing.
 */
export async function uploadMultipleImagesToCloudinary(
  buffers: Buffer[],
  options: CloudinaryUploadOptions = {},
): Promise<CloudinaryImage[]> {
  if (buffers.length === 0) return [];

  const results = await Promise.allSettled(
    buffers.map((buffer) => uploadImageToCloudinary(buffer, options)),
  );

  const uploaded: CloudinaryImage[] = [];
  let firstError: unknown;

  for (const outcome of results) {
    if (outcome.status === "fulfilled") {
      uploaded.push(outcome.value);
    } else if (!firstError) {
      firstError = outcome.reason;
    }
  }

  if (firstError) {
    if (uploaded.length > 0) {
      await deleteImagesFromCloudinary(uploaded.map((img) => img.public_id)).catch((cleanupErr) => {
        console.error("Failed to clean up partial Cloudinary uploads:", cleanupErr);
      });
    }
    throw firstError instanceof Error ? firstError : new AppError("One or more image uploads failed", 502);
  }

  return uploaded;
}

/**
 * Deletes a single image from Cloudinary by `public_id`.
 */
export async function deleteImageFromCloudinary(publicId: string): Promise<void> {
  if (!publicId) return;

  const result = await cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
  });

  if (result.result !== "ok" && result.result !== "not found") {
    throw new AppError(`Cloudinary deletion failed for "${publicId}": ${result.result}`, 502);
  }
}

/**
 * Deletes multiple images from Cloudinary by `public_id`.
 */
export async function deleteImagesFromCloudinary(publicIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(publicIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  await cloudinary.api.delete_resources(uniqueIds, {
    resource_type: "image",
  });
}
