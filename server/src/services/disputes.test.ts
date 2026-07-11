import { describe, it, expect } from "vitest";
import { tallyOutcome } from "./disputes.js";

describe("tallyOutcome", () => {
  it("is inconclusive with no votes", () => {
    expect(tallyOutcome(0, 0)).toBe("inconclusive");
  });
  it("needs a strict >60% majority", () => {
    expect(tallyOutcome(6, 4)).toBe("inconclusive"); // exactly 60%
    expect(tallyOutcome(7, 3)).toBe("challenger"); // 70%
    expect(tallyOutcome(3, 7)).toBe("challenged");
  });
  it("a near-tie is inconclusive", () => {
    expect(tallyOutcome(5, 5)).toBe("inconclusive");
    expect(tallyOutcome(11, 9)).toBe("inconclusive"); // 55%
  });
  it("a landslide is decisive", () => {
    expect(tallyOutcome(20, 1)).toBe("challenger");
  });
});
