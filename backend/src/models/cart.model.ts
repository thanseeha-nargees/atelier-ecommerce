import mongoose, { type Document, type Model, Schema, type Types } from "mongoose";

export interface CartItemAttributes {
  _id: Types.ObjectId;
  product: Types.ObjectId;
  color?: string;
  size?: string;
  quantity: number;
  priceSnapshot: number;
}

export interface CartAttributes {
  user: Types.ObjectId;
  items: Types.DocumentArray<CartItemAttributes & Document>;
  createdAt: Date;
  updatedAt: Date;
}

export interface CartDocument extends CartAttributes, Document {}

const cartItemSchema = new Schema<CartItemAttributes>(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    color: {
      type: String,
      trim: true,
    },
    size: {
      type: String,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    priceSnapshot: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: true },
);

const cartSchema = new Schema<CartDocument>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    items: {
      type: [cartItemSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

export const Cart: Model<CartDocument> =
  mongoose.models.Cart ?? mongoose.model<CartDocument>("Cart", cartSchema);
