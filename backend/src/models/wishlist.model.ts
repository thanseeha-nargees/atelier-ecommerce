import mongoose, { type Document, type Model, Schema, type Types } from "mongoose";

export interface WishlistAttributes {
  user: Types.ObjectId;
  products: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export interface WishlistDocument extends WishlistAttributes, Document {}

const wishlistSchema = new Schema<WishlistDocument>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    products: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "Product",
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

export const Wishlist: Model<WishlistDocument> =
  mongoose.models.Wishlist ??
  mongoose.model<WishlistDocument>("Wishlist", wishlistSchema);
