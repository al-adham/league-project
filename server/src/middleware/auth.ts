import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "../util/tokens.js";
import { forbidden, unauthorized } from "../util/http.js";

/** Require a valid access token. Populates req.user. */
export function authMiddleware(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return next(unauthorized("Missing bearer token"));
  }
  const token = header.slice("Bearer ".length);
  try {
    req.user = verifyAccessToken(token);
    next();
  } catch {
    next(unauthorized("Invalid or expired token"));
  }
}

/**
 * Populate req.user when a valid bearer token is present, but never reject.
 * For public endpoints whose response is enriched for logged-in viewers.
 */
export function optionalAuthMiddleware(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    try {
      req.user = verifyAccessToken(header.slice("Bearer ".length));
    } catch {
      /* anonymous viewer */
    }
  }
  next();
}

/** Require the authenticated user to be an admin. Run after authMiddleware. */
export function adminMiddleware(req: Request, _res: Response, next: NextFunction) {
  if (!req.user?.is_admin) return next(forbidden("Admin access required"));
  next();
}
