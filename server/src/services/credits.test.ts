import { describe, it, expect } from "vitest";
import { canAfford, COSTS } from "./credits.js";

describe("canAfford", () => {
  it("allows spending when balance covers cost", () => {
    expect(canAfford(100, 25)).toBe(true);
    expect(canAfford(25, 25)).toBe(true);
  });
  it("rejects when balance is short", () => {
    expect(canAfford(10, 25)).toBe(false);
    expect(canAfford(0, 1)).toBe(false);
  });
  it("rejects negative costs", () => {
    expect(canAfford(100, -5)).toBe(false);
  });
});

describe("COSTS", () => {
  it("has the expected credit costs", () => {
    expect(COSTS.username_change).toBe(25);
    expect(COSTS.record_reset).toBe(100);
    expect(COSTS.double_xp).toBe(15);
    expect(COSTS.escalation).toBe(2);
  });
});
