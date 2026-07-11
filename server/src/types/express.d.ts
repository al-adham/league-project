import type { AccessClaims } from "../util/tokens.js";

declare global {
  namespace Express {
    interface Request {
      user?: AccessClaims;
    }
  }
}

export {};
