import { describe, it, expect } from "vitest";
import { remainingMaps } from "./veto.js";

const POOL = ["Raid", "Standoff", "Slums", "Dig", "Hijacked", "Express"];

describe("remainingMaps", () => {
  it("returns the full pool when nothing is banned", () => {
    expect(remainingMaps(POOL, [])).toEqual(POOL);
  });
  it("removes banned maps", () => {
    expect(remainingMaps(POOL, ["Raid", "Dig"])).toEqual([
      "Standoff",
      "Slums",
      "Hijacked",
      "Express",
    ]);
  });
  it("is case-insensitive on bans", () => {
    expect(remainingMaps(POOL, ["raid", "EXPRESS"])).toEqual([
      "Standoff",
      "Slums",
      "Dig",
      "Hijacked",
    ]);
  });
  it("preserves pool order", () => {
    expect(remainingMaps(POOL, ["Slums"])).toEqual([
      "Raid",
      "Standoff",
      "Dig",
      "Hijacked",
      "Express",
    ]);
  });
});
