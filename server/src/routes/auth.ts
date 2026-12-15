import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { execute, queryOne } from "../db/pool.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, conflict, unauthorized } from "../util/http.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../util/tokens.js";
import { env } from "../env.js";
import type { User } from "@shared/types.js";

const router = Router();

/**
 * Brute-force / credential-stuffing guard on the credential endpoints.
 * Stricter than the global limiter: a handful of attempts per IP per window.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts, please try again later" },
});

interface UserRow extends RowDataPacket, User {
  password_hash: string;
  token_version?: number;
}

const REFRESH_COOKIE = "lp_refresh";
const refreshCookieOpts = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: "lax" as const,
  path: "/api/auth",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

function publicUser(u: UserRow): User {
  // Drop the hash so it never reaches a response.
  const { password_hash: _passwordHash, token_version: _tokenVersion, ...rest } = u;
  return rest;
}

/**
 * Sign a fresh access token for `pu`, set (rotate) the refresh cookie on `res`,
 * and return the access token. Shared by register/login/refresh.
 */
function issueSession(res: import("express").Response, pu: User, tokenVersion = 0): string {
  const accessToken = signAccessToken({
    sub: pu.id,
    username: pu.username,
    is_admin: !!pu.is_admin,
  });
  res.cookie(REFRESH_COOKIE, signRefreshToken(pu.id, tokenVersion), refreshCookieOpts);
  return accessToken;
}

const registerSchema = z.object({
  username: z.string().min(3).max(50).regex(/^[A-Za-z0-9_]+$/, "alphanumeric/underscore only"),
  email: z.string().email().max(100),
  password: z.string().min(8).max(100),
  gamertag: z.string().max(100).optional(),
});

router.post(
  "/register",
  authLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { username, email, password, gamertag } = req.body;
    const existing = await queryOne<UserRow>(
      `SELECT id FROM users WHERE username = :username OR email = :email`,
      { username, email }
    );
    if (existing) throw conflict("Username or email already taken");

    const hash = await bcrypt.hash(password, 10);
    const result = await execute(
      `INSERT INTO users (username, email, password_hash, gamertag)
       VALUES (:username, :email, :hash, :gamertag)`,
      { username, email, hash, gamertag: gamertag ?? null }
    );
    const user = await queryOne<UserRow>(`SELECT * FROM users WHERE id = :id`, {
      id: result.insertId,
    });
    const pu = publicUser(user!);
    const accessToken = issueSession(res, pu);
    res.status(201).json({ accessToken, user: pu });
  })
);

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post(
  "/login",
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await queryOne<UserRow>(
      `SELECT * FROM users WHERE email = :email`,
      { email }
    );
    if (!user) throw unauthorized("Invalid credentials");
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) throw unauthorized("Invalid credentials");

    const pu = publicUser(user);
    const accessToken = issueSession(res, pu, user.token_version ?? 0);
    res.json({ accessToken, user: pu });
  })
);

router.post(
  "/refresh",
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (!token) throw unauthorized("No refresh token");
    let payload: { sub: number; ver: number };
    try {
      payload = verifyRefreshToken(token);
    } catch {
      throw unauthorized("Invalid refresh token");
    }
    const user = await queryOne<UserRow>(`SELECT * FROM users WHERE id = :id`, {
      id: payload.sub,
    });
    if (!user) throw unauthorized("User no longer exists");
    // A logout since this token was issued bumps token_version (LP-29).
    if (payload.ver !== (user.token_version ?? 0)) throw unauthorized("Session has ended");
    const pu = publicUser(user);
    // issueSession rotates the refresh cookie too.
    const accessToken = issueSession(res, pu, user.token_version ?? 0);
    res.json({ accessToken, user: pu });
  })
);

router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (token) {
      try {
        const { sub } = verifyRefreshToken(token);
        // Bumping the version kills this refresh token and any copies of it.
        await execute(`UPDATE users SET token_version = token_version + 1 WHERE id = :id`, { id: sub });
      } catch {
        // Expired or tampered cookie: nothing to revoke, just clear it.
      }
    }
    res.clearCookie(REFRESH_COOKIE, { path: "/api/auth" });
    res.json({ ok: true });
  })
);

export default router;
