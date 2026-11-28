import { type NextFunction, type Request, type Response, Router } from "express";
import {
  forgotPasswordHandler,
  loginHandler,
  meHandler,
  registerHandler,
  resetPasswordHandler,
  verifyResetTokenHandler,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { AppError } from "../middleware/errorHandler.js";
import { validate } from "../middleware/validate.js";
import {
  forgotPasswordBodySchema,
  loginBodySchema,
  registerBodySchema,
  resetPasswordBodySchema,
  verifyResetTokenQuerySchema,
} from "../validators/auth.validator.js";

const router = Router();

function createIpRateLimiter(maxRequests: number, windowMs: number, message: string) {
  const requestLog = new Map<string, number[]>();

  return (req: Request, _res: Response, next: NextFunction): void => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const recent = (requestLog.get(clientIp) ?? []).filter(
      (ts) => now - ts < windowMs,
    );

    if (recent.length >= maxRequests) {
      next(new AppError(message, 429));
      return;
    }

    recent.push(now);
    requestLog.set(clientIp, recent);
    next();
  };
}

const forgotPasswordRateLimit = createIpRateLimiter(
  5,
  15 * 60_000,
  "Too many password reset requests. Please try again in a few minutes.",
);

const resetPasswordRateLimit = createIpRateLimiter(
  10,
  15 * 60_000,
  "Too many password reset attempts. Please try again in a few minutes.",
);

router.post("/register", validate({ body: registerBodySchema }), registerHandler);
router.post("/login", validate({ body: loginBodySchema }), loginHandler);
router.get("/me", authenticate, meHandler);
router.post(
  "/forgot-password",
  forgotPasswordRateLimit,
  validate({ body: forgotPasswordBodySchema }),
  forgotPasswordHandler,
);
router.get(
  "/reset-password/verify",
  validate({ query: verifyResetTokenQuerySchema }),
  verifyResetTokenHandler,
);
router.post(
  "/reset-password",
  resetPasswordRateLimit,
  validate({ body: resetPasswordBodySchema }),
  resetPasswordHandler,
);

export default router;
