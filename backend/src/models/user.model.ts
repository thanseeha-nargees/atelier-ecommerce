import bcrypt from "bcryptjs";
import mongoose, { type Document, type Model, Schema } from "mongoose";
import { env } from "../config/env.js";
import type { ShippingAddress } from "./order.model.js";

export const USER_ROLES = ["customer", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const EMAIL_DELIVERY_STATUSES = [
  "pending",
  "sending",
  "sent",
  "failed",
] as const;
export type EmailDeliveryStatus = (typeof EMAIL_DELIVERY_STATUSES)[number];

export interface UserAttributes {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  isActive: boolean;
  defaultShippingAddress?: ShippingAddress;
  welcomeEmailStatus: EmailDeliveryStatus;
  welcomeEmailSentAt?: Date;
  welcomeEmailMessageId?: string;
  welcomeEmailError?: string;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserDocument extends UserAttributes, Document {
  comparePassword(candidatePassword: string): Promise<boolean>;
}

const userSchema = new Schema<UserDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      required: true,
      enum: USER_ROLES,
      default: "customer",
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
    defaultShippingAddress: {
      type: {
        fullName: { type: String, trim: true },
        email: { type: String, trim: true, lowercase: true },
        phone: { type: String, trim: true },
        houseApartment: { type: String, trim: true },
        streetArea: { type: String, trim: true },
        city: { type: String, trim: true },
        state: { type: String, trim: true },
        pinCode: { type: String, trim: true },
      },
      _id: false,
      default: undefined,
    },
    welcomeEmailStatus: {
      type: String,
      required: true,
      enum: EMAIL_DELIVERY_STATUSES,
      default: "pending",
    },
    welcomeEmailSentAt: {
      type: Date,
    },
    welcomeEmailMessageId: {
      type: String,
      trim: true,
    },
    welcomeEmailError: {
      type: String,
      trim: true,
    },
    passwordResetTokenHash: {
      type: String,
      select: false,
      index: true,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.password;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.password;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.__v;
        return ret;
      },
    },
  },
);

userSchema.pre("save", async function hashPasswordBeforeSave() {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, env.auth.bcryptSaltRounds);
});

userSchema.methods.comparePassword = async function comparePassword(
  candidatePassword: string,
): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

export const User: Model<UserDocument> =
  mongoose.models.User ?? mongoose.model<UserDocument>("User", userSchema);
