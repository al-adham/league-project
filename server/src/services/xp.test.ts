import { describe, it, expect } from "vitest";
import { winXp, resolveTier, rankProgress, XP_WIN_BASE } from "./xp.js";
import type { RankTier } from "@shared/types.js";

const tiers: RankTier[] = [
  { id: 1, name: "Bronze", min_xp: 0, max_xp: 499, icon_url: null, color_hex: null },
  { id: 2, name: "Silver", min_xp: 500, max_xp: 1499, icon_url: null, color_hex: null },
  { id: 3, name: "Gold", min_xp: 1500, max_xp: 3499, icon_url: null, color_hex: null },
];

describe("winXp", () => {
  it("is base XP for an even match", () => {
    expect(winXp(1000, 1000)).toBe(XP_WIN_BASE);
  });
  it("adds an upset bonus for beating a stronger team", () => {
    expect(winXp(1000, 1200)).toBe(XP_WIN_BASE + 20);
  });
  it("never goes below base when beating a weaker team", () => {
    expect(winXp(1300, 900)).toBe(XP_WIN_BASE);
  });
  it("caps the bonus at +50", () => {
    expect(winXp(1000, 2000)).toBe(XP_WIN_BASE + 50);
  });
});

describe("resolveTier", () => {
  it("maps XP to the right tier", () => {
    expect(resolveTier(0, tiers)?.name).toBe("Bronze");
    expect(resolveTier(750, tiers)?.name).toBe("Silver");
    expect(resolveTier(3499, tiers)?.name).toBe("Gold");
  });
});

describe("rankProgress", () => {
  it("reports progress within a tier", () => {
    const p = rankProgress(1000, tiers); // Silver 500..1499, next Gold@1500
    expect(p.tier?.name).toBe("Silver");
    expect(p.next?.name).toBe("Gold");
    expect(p.progress).toBeCloseTo(0.5, 1);
  });
  it("is full progress at the top tier", () => {
    const p = rankProgress(3000, tiers);
    expect(p.tier?.name).toBe("Gold");
    expect(p.next).toBeNull();
    expect(p.progress).toBe(1);
  });
});
