import { type NextFunction, type Request, type Response, Router } from "express";
import { assistantChatHandler } from "../controllers/assistant.controller.js";
import { AppError } from "../middleware/errorHandler.js";
import { validate } from "../middleware/validate.js";
import { assistantChatBodySchema } from "../validators/assistant.validator.js";

const router = Router();

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const requestLog = new Map<string, number[]>();

function assistantRateLimit(req: Request, _res: Response, next: NextFunction): void {
  const clientIp = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const recent = (requestLog.get(clientIp) ?? []).filter(
    (timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS,
  );

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    next(
      new AppError(
        "Too many assistant requests. Please wait a moment before asking again.",
        429,
      ),
    );
    return;
  }

  recent.push(now);
  requestLog.set(clientIp, recent);
  next();
}

router.post(
  "/chat",
  assistantRateLimit,
  validate({ body: assistantChatBodySchema }),
  assistantChatHandler,
);

export default router;
