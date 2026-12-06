import { describe, it, expect } from "vitest";
import { httpUrl, proofUrl } from "./zod.js";

describe("httpUrl", () => {
  it("accepts http(s) and rejects other schemes", () => {
    expect(httpUrl().safeParse("https://imgur.com/a.png").success).toBe(true);
    expect(httpUrl().safeParse("javascript:alert(1)").success).toBe(false);
    expect(httpUrl().safeParse("data:text/html,x").success).toBe(false);
  });
});

describe("proofUrl", () => {
  const ok = (v: string) => proofUrl().safeParse(v).success;

  it("accepts external http(s) links", () => {
    expect(ok("https://imgur.com/a.png")).toBe(true);
  });

  it("accepts server-generated upload paths", () => {
    expect(ok("/uploads/scoreboards/12-3f2a9c1e-aaaa-bbbb-cccc-123456789abc.png")).toBe(true);
    expect(ok("/uploads/avatars/anon-x_y.webp")).toBe(true);
  });

  it("rejects traversal, other extensions and dangerous schemes", () => {
    expect(ok("/uploads/../secret.png")).toBe(false);
    expect(ok("/uploads/scoreboards/../../etc.png")).toBe(false);
    expect(ok("/uploads/scoreboards/x.svg")).toBe(false);
    expect(ok("/etc/passwd")).toBe(false);
    expect(ok("javascript:alert(1)")).toBe(false);
  });
});
