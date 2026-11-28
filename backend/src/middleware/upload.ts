import multer, { type FileFilterCallback } from "multer";
import type { Request, RequestHandler } from "express";
import { AppError } from "./errorHandler.js";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function imageFileFilter(
  _req: Request,
  file: Express.Multer.File,
  callback: FileFilterCallback,
): void {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
    callback(
      new AppError(
        `Unsupported file type: ${file.mimetype}. Allowed types: JPEG, PNG, WebP, AVIF.`,
        400,
      ),
    );
    return;
  }

  callback(null, true);
}

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
  },
  fileFilter: imageFileFilter,
});

/**
 * Middleware for handling a single image upload in memory.
 */
export function uploadSingleImage(fieldName = "image"): RequestHandler {
  return imageUpload.single(fieldName);
}

/**
 * Middleware for handling multiple image uploads in memory.
 */
export function uploadMultipleImages(fieldName = "images", maxCount = 8): RequestHandler {
  return imageUpload.array(fieldName, maxCount);
}
