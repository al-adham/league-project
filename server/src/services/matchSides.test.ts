import { describe, it, expect } from "vitest";
import { opponentOf } from "./matchSides.js";

describe("opponentOf", () => {
  const match = { challenger_team_id: 7, challenged_team_id: 9 };

  it("returns the other team for either side", () => {
    expect(opponentOf(match, 7)).toBe(9);
    expect(opponentOf(match, 9)).toBe(7);
  });
});
