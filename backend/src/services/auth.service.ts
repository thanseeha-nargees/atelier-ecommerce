import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";
import { User, type UserDocument, type UserRole } from "../models/user.model.js";
import { sendWelcomeEmailForUser } from "./email.service.js";
import type { LoginInput, RegisterInput } from "../validators/auth.validator.js";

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
