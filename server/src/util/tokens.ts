import jwt from "jsonwebtoken";
import { env } from "../env.js";

export interface AccessClaims {
  sub: number; // user id
  username: string;
  is_admin: boolean;
}

export function signAccessToken(claims: AccessClaims): string {
  return jwt.sign(claims, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessTtl as jwt.SignOptions["expiresIn"],
  });
}

export function signRefreshToken(userId: number): string {
  return jwt.sign({ sub: userId }, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshTtl as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): AccessClaims {
  return jwt.verify(token, env.jwt.accessSecret) as unknown as AccessClaims;
}

export function verifyRefreshToken(token: string): { sub: number } {
  return jwt.verify(token, env.jwt.refreshSecret) as unknown as { sub: number };
}
