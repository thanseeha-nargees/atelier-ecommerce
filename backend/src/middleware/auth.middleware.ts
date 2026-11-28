import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User, type UserRole } from "../models/user.model.js";
import type { AccessTokenPayload } from "../services/auth.service.js";
import { AppError } from "./errorHandler.js";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Verifies the Bearer JWT access token and attaches the active user to `req.user`.
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppError("Authentication required", 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError("Authentication required", 401);
    }

    let decoded: AccessTokenPayload;
    try {
      decoded = jwt.verify(token, env.auth.jwtSecret) as AccessTokenPayload;
    } catch {
      throw new AppError("Invalid or expired token", 401);
    }

    if (!decoded.sub) {
      throw new AppError("Invalid token", 401);
    }

    const user = await User.findById(decoded.sub).exec();
    if (!user) {
      throw new AppError("User account no longer exists", 401);
    }

    if (!user.isActive) {
      throw new AppError("Account is inactive", 403);
    }

    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Restricts route access to users matching one of the allowed roles.
 */
export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError("Authentication required", 401));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError("You do not have permission to perform this action", 403));
      return;
    }

    next();
  };
}

