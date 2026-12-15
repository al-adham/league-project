import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import type { AddressInfo } from "node:net";

// One fake user row stands in for the users table.
const user = {
  id: 7,
  username: "adham",
  email: "adham@test.com",
  password_hash: bcrypt.hashSync("password123", 4),
  is_admin: 0,
  token_version: 0,
};

const execute = vi.fn(async (sql: string) => {
  if (/SET token_version = token_version \+ 1/.test(sql)) user.token_version += 1;
  return { insertId: 0, affectedRows: 1 };
});
vi.mock("../db/pool.js", () => ({
  queryOne: vi.fn(async () => ({ ...user })),
  execute: (sql: string) => execute(sql),
}));

const { default: authRouter } = await import("./auth.js");
const { errorHandler } = await import("../util/http.js");

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/auth", authRouter);
app.use(errorHandler);
const server = app.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth`;
afterAll(() => server.close());

/** Pull "lp_refresh=..." out of a Set-Cookie header. */
function refreshCookie(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  const m = raw.match(/lp_refresh=[^;]*/);
  return m ? m[0] : "";
}

const post = (path: string, body?: unknown, cookie?: string) =>
  fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

beforeEach(() => {
  user.token_version = 0;
  execute.mockClear();
});

describe("refresh token after logout (LP-29, TC-6-02)", () => {
  it("a refresh token works until logout", async () => {
    const login = await post("/login", { email: user.email, password: "password123" });
    expect(login.status).toBe(200);
    const cookie = refreshCookie(login);
    expect(cookie).not.toBe("");

    const refresh = await post("/refresh", undefined, cookie);
    expect(refresh.status).toBe(200);
  });

  it("logout clears the cookie and the old token is refused afterwards", async () => {
    const login = await post("/login", { email: user.email, password: "password123" });
    const stolenCopy = refreshCookie(login);

    const logout = await post("/logout", undefined, stolenCopy);
    expect(logout.status).toBe(200);
    expect(logout.headers.get("set-cookie")).toMatch(/lp_refresh=;/);
    expect(user.token_version).toBe(1);

    const replay = await post("/refresh", undefined, stolenCopy);
    expect(replay.status).toBe(401);
  });

  it("logging in again after logout gives a token that works", async () => {
    user.token_version = 3;
    const login = await post("/login", { email: user.email, password: "password123" });
    const refresh = await post("/refresh", undefined, refreshCookie(login));
    expect(refresh.status).toBe(200);
  });

  it("logout without a cookie still succeeds and revokes nothing", async () => {
    const res = await post("/logout");
    expect(res.status).toBe(200);
    expect(execute).not.toHaveBeenCalled();
  });

  it("never returns password_hash or token_version", async () => {
    const login = await post("/login", { email: user.email, password: "password123" });
    const body = (await login.json()) as { user: Record<string, unknown> };
    expect(body.user).not.toHaveProperty("password_hash");
    expect(body.user).not.toHaveProperty("token_version");
  });
});
