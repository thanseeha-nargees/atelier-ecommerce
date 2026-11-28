import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().min(1).default("http://localhost:3000"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  CLOUDINARY_CLOUD_NAME: z.string().min(1, "CLOUDINARY_CLOUD_NAME is required"),
  CLOUDINARY_API_KEY: z.string().min(1, "CLOUDINARY_API_KEY is required"),
  CLOUDINARY_API_SECRET: z.string().min(1, "CLOUDINARY_API_SECRET is required"),
  CLOUDINARY_UPLOAD_FOLDER: z.string().min(1).default("atelier"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().min(1).default("7d"),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  RAZORPAY_KEY_ID: z.string().trim().optional().or(z.literal("")),
  RAZORPAY_KEY_SECRET: z.string().trim().optional().or(z.literal("")),
  RAZORPAY_WEBHOOK_SECRET: z.string().trim().optional().or(z.literal("")),
  GEMINI_API_KEY: z.string().trim().optional().or(z.literal("")),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
  BREVO_API_KEY: z.string().trim().optional().or(z.literal("")),
  BREVO_SENDER_EMAIL: z.string().trim().optional().or(z.literal("")),
  BREVO_SENDER_NAME: z.string().trim().min(1).default("ATELIER"),
  STOREFRONT_URL: z.string().trim().optional().or(z.literal("")),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = Object.freeze({
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  corsOrigin: parsed.data.CORS_ORIGIN.split(",").map((origin) => origin.trim()),
  mongodbUri: parsed.data.MONGODB_URI,
  cloudinary: Object.freeze({
    cloudName: parsed.data.CLOUDINARY_CLOUD_NAME,
    apiKey: parsed.data.CLOUDINARY_API_KEY,
    apiSecret: parsed.data.CLOUDINARY_API_SECRET,
    uploadFolder: parsed.data.CLOUDINARY_UPLOAD_FOLDER,
  }),
  auth: Object.freeze({
    jwtSecret: parsed.data.JWT_SECRET,
    jwtExpiresIn: parsed.data.JWT_EXPIRES_IN,
    bcryptSaltRounds: parsed.data.BCRYPT_SALT_ROUNDS,
  }),
  razorpay: Object.freeze({
    keyId: parsed.data.RAZORPAY_KEY_ID || undefined,
    keySecret: parsed.data.RAZORPAY_KEY_SECRET || undefined,
    webhookSecret: parsed.data.RAZORPAY_WEBHOOK_SECRET || undefined,
  }),
  ai: Object.freeze({
    geminiApiKey: parsed.data.GEMINI_API_KEY || undefined,
    geminiModel: parsed.data.GEMINI_MODEL,
  }),
  brevo: Object.freeze({
    apiKey: parsed.data.BREVO_API_KEY || undefined,
    senderEmail: parsed.data.BREVO_SENDER_EMAIL || undefined,
    senderName: parsed.data.BREVO_SENDER_NAME,
  }),
  storefrontUrl:
    parsed.data.STOREFRONT_URL ||
    parsed.data.CORS_ORIGIN.split(",")[0]?.trim() ||
    "http://localhost:3000",
});
