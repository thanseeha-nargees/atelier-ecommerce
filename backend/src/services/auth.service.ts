import crypto from "node:crypto";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";
import { User, type UserDocument, type UserRole } from "../models/user.model.js";
import { sendPasswordResetEmail, sendWelcomeEmailForUser } from "./email.service.js";
import type {
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "../validators/auth.validator.js";

const RESET_TOKEN_EXPIRY_MINUTES = 15;

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
}

export interface SanitizedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthResponse {
  user: SanitizedUser;
  accessToken: string;
}

function sanitizeUser(user: UserDocument): SanitizedUser {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function signToken(user: UserDocument): string {
  const payload: AccessTokenPayload = {
    sub: String(user._id),
    role: user.role,
  };

  return jwt.sign(payload, env.auth.jwtSecret, {
    expiresIn: env.auth.jwtExpiresIn as SignOptions["expiresIn"],
  });
}

/**
 * Registers a new customer account. Always assigns the "customer" role.
 */
export async function registerCustomer(input: RegisterInput): Promise<AuthResponse> {
  const existing = await User.exists({ email: input.email });
  if (existing) {
    throw new AppError("An account with this email already exists", 409);
  }

  const user = await User.create({
    name: input.name,
    email: input.email,
    password: input.password,
    role: "customer",
    isActive: true,
  });

  await sendWelcomeEmailForUser(String(user._id));

  return {
    user: sanitizeUser(user),
    accessToken: signToken(user),
  };
}

/**
 * Authenticates a customer or admin by email and password.
 */
export async function loginUser(input: LoginInput): Promise<AuthResponse> {
  const user = await User.findOne({ email: input.email }).select("+password").exec();
  if (!user) {
    throw new AppError("Invalid email or password", 401);
  }

  const isPasswordValid = await user.comparePassword(input.password);
  if (!isPasswordValid) {
    throw new AppError("Invalid email or password", 401);
  }

  if (!user.isActive) {
    throw new AppError("Account is inactive. Please contact support.", 403);
  }

  return {
    user: sanitizeUser(user),
    accessToken: signToken(user),
  };
}

/**
 * Fetches the currently authenticated active user profile.
 */
export async function getCurrentUser(userId: string): Promise<SanitizedUser> {
  const user = await User.findById(userId).exec();
  if (!user) {
    throw new AppError("User not found", 404);
  }

  if (!user.isActive) {
    throw new AppError("Account is inactive", 403);
  }

  return sanitizeUser(user);
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Generates a single-use password reset token, stores its SHA-256 hash with a 15-minute
 * expiry, and sends the reset link via Brevo. Always returns a generic message.
 */
export async function requestPasswordReset(
  email: string,
): Promise<{ message: string }> {
  const genericMessage =
    "If an account exists for that email address, we have sent a password reset link.";

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
    role: "customer",
    isActive: true,
  }).exec();

  if (!user) {
    return { message: genericMessage };
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MINUTES * 60_000);

  user.passwordResetTokenHash = tokenHash;
  user.passwordResetExpiresAt = expiresAt;
  await user.save();

  const storefrontBase = env.storefrontUrl.replace(/\/+$/, "");
  const resetUrl = `${storefrontBase}/reset-password?token=${encodeURIComponent(rawToken)}`;

  await sendPasswordResetEmail({
    email: user.email,
    name: user.name,
    resetUrl,
    expiresInMinutes: RESET_TOKEN_EXPIRY_MINUTES,
  });

  return { message: genericMessage };
}

/**
 * Verifies that a raw password reset token matches an active, unexpired customer request.
 */
export async function verifyPasswordResetToken(
  rawToken: string,
): Promise<{ valid: boolean }> {
  const tokenHash = hashResetToken(rawToken.trim());
  const exists = await User.exists({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
    role: "customer",
    isActive: true,
  }).exec();

  if (!exists) {
    throw new AppError("This password reset link is invalid or has expired.", 400);
  }

  return { valid: true };
}

/**
 * Resets a customer password using a valid single-use reset token and immediately
 * invalidates the token.
 */
export async function resetPasswordWithToken(
  input: ResetPasswordInput,
): Promise<{ message: string }> {
  const tokenHash = hashResetToken(input.token.trim());
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
    role: "customer",
    isActive: true,
  })
    .select("+password +passwordResetTokenHash +passwordResetExpiresAt")
    .exec();

  if (!user) {
    throw new AppError("This password reset link is invalid or has expired.", 400);
  }

  user.password = input.password;
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();

  return {
    message: "Your password has been reset successfully. Please sign in.",
  };
}
