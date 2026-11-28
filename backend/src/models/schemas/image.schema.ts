import { Schema } from "mongoose";

export interface CloudinaryImage {
  secure_url: string;
  public_id: string;
}

export const cloudinaryImageFields = {
  secure_url: {
    type: String,
    required: true,
    trim: true,
  },
  public_id: {
    type: String,
    required: true,
    trim: true,
  },
} as const;

/**
 * Reusable Mongoose sub-schema for storing Cloudinary image references in MongoDB.
 */
export const imageSchema = new Schema<CloudinaryImage>(cloudinaryImageFields, {
  _id: false,
});
