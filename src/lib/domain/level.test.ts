import { describe, expect, it } from "vitest";
import {
  applyAdjustment,
  formatLevel,
  formatLevelDelta,
  fromDisplayLevel,
  isValidAnswers,
  suggestRating,
  toDisplayLevel,
} from "./level";

describe("self-assessment", () => {
  it("maps answers linearly onto 1.5–9.0", () => {
    expect(suggestRating([0, 0, 0, 0, 0])).toBe(1.5);
    expect(suggestRating([3, 3, 3, 3, 3])).toBe(9);
    expect(suggestRating([2, 2, 2, 2, 2])).toBe(6.5);
    expect(suggestRating([1, 2, 1, 2, 1])).toBe(5);
  });

  it("validates answers", () => {
    expect(isValidAnswers([0, 1, 2, 3, 0])).toBe(true);
    expect(isValidAnswers([0, 1, 2, 3])).toBe(false);
    expect(isValidAnswers([0, 1, 2, 3, 4])).toBe(false);
    expect(isValidAnswers([0, 1, 2, 3, 1.5])).toBe(false);
    expect(() => suggestRating([9, 9, 9, 9, 9])).toThrow();
  });

  it("allows ±1.0 adjustment, clamped to 1.0–10.0", () => {
    expect(applyAdjustment(6.5, 0.3)).toBe(6.8);
    expect(applyAdjustment(6.5, -2)).toBe(5.5);
    expect(applyAdjustment(9, 1)).toBe(10);
    expect(applyAdjustment(1.5, -1)).toBe(1);
    expect(applyAdjustment(6.1, 0.2)).toBe(6.3); // no float noise
  });
});

describe("display scale (10–100)", () => {
  it("shows the level ×10, rounded", () => {
    expect(toDisplayLevel(6.5)).toBe(65);
    expect(toDisplayLevel(6.54)).toBe(65);
    expect(toDisplayLevel(6.55)).toBe(66);
    expect(formatLevel(1)).toBe("10");
    expect(formatLevel(10)).toBe("100");
    expect(formatLevel(null)).toBe("–");
  });

  it("converts display values back", () => {
    expect(fromDisplayLevel(65)).toBe(6.5);
    expect(fromDisplayLevel(72)).toBe(7.2);
  });

  it("formats deltas with sign and one decimal", () => {
    expect(formatLevelDelta(0.12)).toBe("+1,2");
    expect(formatLevelDelta(-0.05)).toBe("−0,5");
    expect(formatLevelDelta(0.001)).toBe("0");
  });
});
