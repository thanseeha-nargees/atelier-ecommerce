import { Router, type Request, type Response } from "express";
import { getDatabaseStatus } from "../config/database.js";
import { env } from "../config/env.js";

const router = Router();

router.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: {
      service: "atelier-backend",
      status: "ok",
      environment: env.nodeEnv,
      database: getDatabaseStatus(),
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
