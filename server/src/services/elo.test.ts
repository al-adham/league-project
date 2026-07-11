import { describe, it, expect } from "vitest";
import { expectedScore, newRating, computeEloUpdate } from "./elo.js";

describe("elo", () => {
  it("equal ratings expect a 0.5 score", () => {
    expect(expectedScore(1000, 1000)).toBeCloseTo(0.5, 5);
  });

  it("higher-rated player expects more than 0.5", () => {
    expect(expectedScore(1200, 1000)).toBeGreaterThan(0.5);
    expect(expectedScore(1000, 1200)).toBeLessThan(0.5);
  });

  it("a win raises rating, a loss lowers it", () => {
    expect(newRating(1000, 1000, 1)).toBeGreaterThan(1000);
    expect(newRating(1000, 1000, 0)).toBeLessThan(1000);
  });

  it("evenly-matched win moves exactly +/- K/2 (16)", () => {
    const { winner, loser } = computeEloUpdate(1000, 1000);
    expect(winner.delta).toBe(16);
    expect(loser.delta).toBe(-16);
  });

  it("deltas are conserved (zero-sum)", () => {
    const { winner, loser } = computeEloUpdate(1300, 900);
    expect(winner.delta + loser.delta).toBe(0);
  });

  it("upset (low beats high) yields a large swing", () => {
    const { winner } = computeEloUpdate(900, 1300); // 900 wins as winnerRating arg
    expect(winner.delta).toBeGreaterThan(16);
  });
});
