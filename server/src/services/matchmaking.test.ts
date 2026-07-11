import { describe, it, expect } from "vitest";
import { withinRatingBand, withinCooldown } from "./matchmaking.js";

describe("withinRatingBand", () => {
  it("accepts equal ratings", () => {
    expect(withinRatingBand(1000, 1000, 200)).toBe(true);
  });
  it("accepts a gap exactly at the limit", () => {
    expect(withinRatingBand(1000, 1200, 200)).toBe(true);
    expect(withinRatingBand(1200, 1000, 200)).toBe(true);
  });
  it("rejects a gap over the limit", () => {
    expect(withinRatingBand(1000, 1201, 200)).toBe(false);
    expect(withinRatingBand(1500, 900, 200)).toBe(false);
  });
});

describe("withinCooldown", () => {
  const now = Date.parse("2026-07-01T12:00:00Z");
  it("is true just after joining", () => {
    expect(withinCooldown("2026-07-01T06:00:00Z", 24, now)).toBe(true); // 6h ago
  });
  it("is false once the window elapses", () => {
    expect(withinCooldown("2026-06-30T06:00:00Z", 24, now)).toBe(false); // 30h ago
  });
  it("is false exactly at the boundary", () => {
    expect(withinCooldown("2026-06-30T12:00:00Z", 24, now)).toBe(false); // 24h ago
  });
});
