import { describe, expect, it } from "vitest";
import { rateMatchSchema } from "./ratings";

const userId = "7e47e08b-d0e8-4ceb-adf6-75b997c16d07";

describe("rateMatchSchema", () => {
  it("accepts a rating, skill votes or both", () => {
    expect(rateMatchSchema.safeParse({ ratings: [{ userId, score: 7.5 }] }).success).toBe(true);
    expect(rateMatchSchema.safeParse({ ratings: [{ userId, skills: { att: 2, def: null } }] }).success).toBe(true);
    expect(rateMatchSchema.safeParse({ ratings: [{ userId, score: null, skills: { spd: -1, tec: 0 } }] }).success).toBe(
      true,
    );
  });

  it("rejects skill votes outside −2…+2 or unknown skills", () => {
    expect(rateMatchSchema.safeParse({ ratings: [{ userId, skills: { att: 3 } }] }).success).toBe(false);
    expect(rateMatchSchema.safeParse({ ratings: [{ userId, skills: { att: -3 } }] }).success).toBe(false);
    expect(rateMatchSchema.safeParse({ ratings: [{ userId, skills: { att: 1.5 } }] }).success).toBe(false);
    expect(rateMatchSchema.safeParse({ ratings: [{ userId, skills: { gk: 1 } }] }).success).toBe(false);
  });

  it("rejects the same player twice", () => {
    expect(rateMatchSchema.safeParse({ ratings: [{ userId, score: 5 }, { userId, score: 6 }] }).success).toBe(false);
  });
});
