import { z } from "zod";

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(
    /^(?=.*[A-Za-z])(?=.*\d).+$/,
    "Password must contain at least one letter and one number",
  );

export const registerBodySchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  email: z.string().trim().email("Invalid email address").toLowerCase(),
  password: passwordSchema,
});

export const loginBodySchema = z.object({
  email: z.string().trim().email("Invalid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const forgotPasswordBodySchema = z.object({
  email: z.string().trim().email("Invalid email address").toLowerCase(),
});

export const verifyResetTokenQuerySchema = z.object({
  token: z.string().trim().min(1, "Reset token is required").max(256),
});

export const resetPasswordBodySchema = z.object({
  token: z.string().trim().min(1, "Reset token is required").max(256),
  password: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerBodySchema>;
export type LoginInput = z.infer<typeof loginBodySchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordBodySchema>;
export type VerifyResetTokenQuery = z.infer<typeof verifyResetTokenQuerySchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordBodySchema>;
