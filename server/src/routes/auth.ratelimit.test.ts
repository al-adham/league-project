import { describe, it, expect, vi, afterAll } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import type { AddressInfo } from "node:net";

// Login always fails here (no such user), which is exactly what a brute-force
// attempt looks like. Separate file so the limiter starts from zero.
vi.mock("../db/pool.js", () => ({ queryOne: vi.fn(async () => null), execute: vi.fn() }));

const { default: authRouter } = await import("./auth.js");
const { errorHandler } = await import("../util/http.js");

function startApp(trustProxy: number) {
  const app = express();
  if (trustProxy > 0) app.set("trust proxy", trustProxy);
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/auth", authRouter);
  app.use(errorHandler);
  const server = app.listen(0);
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth/login`;
  return { server, url };
}

const { server, url } = startApp(1);
afterAll(() => server.close());

const badLogin = (ip: string) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: JSON.stringify({ email: "nobody@test.com", password: "wrong-password" }),
  });

describe("login rate limit (LP-30, TC-6-03)", () => {
  it("allows 10 attempts from one IP, then returns 429", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await badLogin("203.0.113.5")).status).toBe(401);
    }
    const blocked = await badLogin("203.0.113.5");
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: "Too many attempts, please try again later" });
  });

  it("does not lock out a different user behind the same proxy", async () => {
    // With trust proxy set, the limiter keys on the real client IP.
    expect((await badLogin("198.51.100.20")).status).toBe(401);
  });
});
