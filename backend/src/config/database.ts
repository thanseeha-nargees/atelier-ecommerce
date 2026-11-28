import mongoose from "mongoose";
import { env } from "./env.js";

const CONNECTION_STATES: Record<number, string> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

let listenersRegistered = false;

/**
 * Establishes the MongoDB connection via Mongoose.
 */
export async function connectDatabase(): Promise<typeof mongoose> {
  if (!listenersRegistered) {
    mongoose.connection.on("connected", () => {
      console.log("MongoDB connected.");
    });

    mongoose.connection.on("error", (err) => {
      console.error("MongoDB connection error:", err);
    });

    mongoose.connection.on("disconnected", () => {
      console.warn("MongoDB disconnected.");
    });

    listenersRegistered = true;
  }

  return mongoose.connect(env.mongodbUri);
}

/**
 * Gracefully closes the active MongoDB connection.
 */
export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}

/**
 * Returns the current Mongoose connection state label.
 */
export function getDatabaseStatus(): string {
  return CONNECTION_STATES[mongoose.connection.readyState] ?? "unknown";
}
