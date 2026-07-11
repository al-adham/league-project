import { describe, it, expect } from "vitest";
import { assignFinalRanks, type EnrollmentSnapshot } from "./season.js";

const e = (
  ladder_id: number,
  team_id: number,
  rating: number,
  wins = 0,
  losses = 0
): EnrollmentSnapshot => ({ ladder_id, team_id, rating, wins, losses });

describe("assignFinalRanks", () => {
  it("ranks a single ladder by rating descending", () => {
    const ranked = assignFinalRanks([e(1, 10, 980), e(1, 11, 1180), e(1, 12, 1090)]);
    const byTeam = Object.fromEntries(ranked.map((r) => [r.team_id, r.final_rank]));
    expect(byTeam[11]).toBe(1);
    expect(byTeam[12]).toBe(2);
    expect(byTeam[10]).toBe(3);
  });

  it("breaks rating ties by wins", () => {
    const ranked = assignFinalRanks([e(1, 10, 1000, 5), e(1, 11, 1000, 9)]);
    const byTeam = Object.fromEntries(ranked.map((r) => [r.team_id, r.final_rank]));
    expect(byTeam[11]).toBe(1);
    expect(byTeam[10]).toBe(2);
  });

  it("ranks each ladder independently", () => {
    const ranked = assignFinalRanks([
      e(1, 10, 1200),
      e(1, 11, 1000),
      e(2, 20, 900),
      e(2, 21, 1500),
    ]);
    const key = (l: number, t: number) =>
      ranked.find((r) => r.ladder_id === l && r.team_id === t)!.final_rank;
    expect(key(1, 10)).toBe(1);
    expect(key(1, 11)).toBe(2);
    expect(key(2, 21)).toBe(1);
    expect(key(2, 20)).toBe(2);
  });

  it("does not mutate the input array", () => {
    const input = [e(1, 10, 980), e(1, 11, 1180)];
    const copy = JSON.parse(JSON.stringify(input));
    assignFinalRanks(input);
    expect(input).toEqual(copy);
  });
});
