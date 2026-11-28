import { z } from "zod";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { User } from "../models/user.model.js";

const adminSetupSchema = z.object({
  ADMIN_SETUP_NAME: z.string().trim().min(2, "ADMIN_SETUP_NAME must be at least 2 characters"),
  ADMIN_SETUP_EMAIL: z.string().trim().email("ADMIN_SETUP_EMAIL must be a valid email").toLowerCase(),
  ADMIN_SETUP_PASSWORD: z
    .string()
    .min(12, "ADMIN_SETUP_PASSWORD must be at least 12 characters")
    .regex(
      /^(?=.*[A-Za-z])(?=.*\d).+$/,
      "ADMIN_SETUP_PASSWORD must contain at least one letter and one number",
    ),
});

async function runAdminSetup(): Promise<void> {
  const parsed = adminSetupSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid admin setup environment variables:", parsed.error.flatten().fieldErrors);
    process.exit(1);
  }

  await connectDatabase();

  try {
    const existingAdmin = await User.exists({ role: "admin" });
    if (existingAdmin) {
      console.error("An admin account already exists. One-time admin setup aborted.");
      process.exitCode = 1;
      return;
    }

    const emailInUse = await User.exists({ email: parsed.data.ADMIN_SETUP_EMAIL });
    if (emailInUse) {
      console.error("ADMIN_SETUP_EMAIL is already registered to an existing user.");
      process.exitCode = 1;
      return;
    }

    await User.create({
      name: parsed.data.ADMIN_SETUP_NAME,
      email: parsed.data.ADMIN_SETUP_EMAIL,
      password: parsed.data.ADMIN_SETUP_PASSWORD,
      role: "admin",
      isActive: true,
    });

    console.log(`Initial admin account created for ${parsed.data.ADMIN_SETUP_EMAIL}.`);
  } finally {
    await disconnectDatabase();
  }
}

runAdminSetup().catch((err) => {
  console.error("Admin setup failed:", err);
  process.exit(1);
});
