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

export interface RefreshClaims {
  sub: number; // user id
  ver: number; // users.token_version when the token was issued
}

export function signRefreshToken(userId: number, tokenVersion = 0): string {
  return jwt.sign({ sub: userId, ver: tokenVersion }, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshTtl as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): AccessClaims {
  return jwt.verify(token, env.jwt.accessSecret) as unknown as AccessClaims;
}

export function verifyRefreshToken(token: string): RefreshClaims {
  const claims = jwt.verify(token, env.jwt.refreshSecret) as unknown as Partial<RefreshClaims>;
  // Tokens issued before LP-29 have no version; treat them as version 0.
  return { sub: Number(claims.sub), ver: claims.ver ?? 0 };
}
