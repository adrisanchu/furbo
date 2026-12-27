import { describe, expect, it } from "vitest";
import {
  aggregateSkills,
  appliedShift,
  baseOffsets,
  currentOffsets,
  fitMean,
  isValidSkillScore,
  matchShifts,
  MAX_OFFSET,
  normalizeOffsets,
  type Nudge,
  type Offsets,
  SHIFT_PER_STEP,
  skillBreakdown,
  skillPrior,
  type SkillVoteTotals,
  zeroOffsets,
} from "./skills";

describe("skillPrior", () => {
  it("is null without valid self-assessment answers", () => {
    expect(skillPrior(null, "any")).toBeNull();
    expect(skillPrior([1, 2, 3], "any")).toBeNull();
    expect(skillPrior([0, 1, 2, 3, 4], "any")).toBeNull();
  });

  it("maps answers onto 1.5–4.5, never the extremes", () => {
    const low = skillPrior([0, 0, 0, 0, 0], "any")!;
    const high = skillPrior([3, 3, 3, 3, 3], "any")!;
    expect(Object.values(low).every((v) => v === 1.5)).toBe(true);
    expect(Object.values(high).every((v) => v === 4.5)).toBe(true);
  });

  it("uses the matching answers per axis", () => {
    // experience 0, frequency 0, fitness 3, technique 0, tactics 0
    const fit = skillPrior([0, 0, 3, 0, 0], "any")!;
    expect(fit.sta).toBe(3.6); // 0.7 × 4.5 + 0.3 × 1.5
    expect(fit.spd).toBe(3.3); // 0.6 × 4.5 + 0.4 × 1.5
    expect(fit.pow).toBe(3); // 0.5 × 4.5 + 0.5 × 1.5
    expect(fit.tec).toBe(1.5);
    expect(fit.def).toBe(1.5);
  });

  it("nudges attack and defence by position, within 1–5", () => {
    const answers = [2, 2, 2, 2, 2];
    const any = skillPrior(answers, "any")!;
    expect(skillPrior(answers, "forward")!.att).toBe(any.att + 0.5);
    expect(skillPrior(answers, "defender")!.def).toBe(any.def + 0.5);
    expect(skillPrior(answers, "goalkeeper")!.att).toBe(any.att - 0.5);
    expect(skillPrior([0, 0, 0, 0, 0], "goalkeeper")!.att).toBe(1);
  });
});

describe("aggregateSkills", () => {
  const allVoted = (sum: number, count: number): SkillVoteTotals =>
    Object.fromEntries(["att", "tec", "sta", "def", "pow", "spd"].map((k) => [k, { sum, count }]));

  it("is empty without an estimate and with too few votes", () => {
    expect(aggregateSkills({}, null)).toBeNull();
    expect(aggregateSkills(allVoted(8, 2), null)).toBeNull();
    expect(aggregateSkills({ att: { sum: 12, count: 3 }, tec: { sum: 12, count: 3 } }, null)).toBeNull();
  });

  it("averages peer votes once an axis has 3 or more", () => {
    const profile = aggregateSkills({ ...allVoted(12, 3), def: { sum: 2, count: 1 } }, null)!;
    expect(profile.axes.find((a) => a.skill === "att")).toMatchObject({ value: 4, display: 80, votes: 3 });
    expect(profile.axes.find((a) => a.skill === "def")).toMatchObject({ value: null, display: null, votes: 1 });
    expect(profile.estimated).toBe(false);
    expect(profile.overall).toBe(80);
  });

  it("shows the estimate from day one and lets votes take over", () => {
    const prior = skillPrior([2, 2, 2, 2, 2], "any")!; // 3.5 everywhere
    const fresh = aggregateSkills({}, prior)!;
    expect(fresh.estimated).toBe(true);
    expect(fresh.axes.every((a) => a.display === 70)).toBe(true);

    // Two votes of 5 weigh as much as the estimate: (2 × 3.5 + 10) / 4 = 4.25
    expect(aggregateSkills({ att: { sum: 10, count: 2 } }, prior)!.axes[0]!.value).toBe(4.25);

    const voted = aggregateSkills(allVoted(5 * 10, 10), prior)!;
    expect(voted.estimated).toBe(false);
    expect(voted.axes[0]!.value).toBeCloseTo((7 + 50) / 12);
  });
});

describe("isValidSkillScore", () => {
  it("accepts whole numbers from 1 to 5", () => {
    expect([1, 3, 5].every(isValidSkillScore)).toBe(true);
    expect([0, 6, 2.5, "3", null].some(isValidSkillScore)).toBe(false);
  });
});

const mean = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0) / Object.values(o).length;
const offsets = (o: Partial<Offsets>): Offsets => ({ ...zeroOffsets(), ...o });

describe("fitMean", () => {
  it("keeps the mean while clamping", () => {
    const v = fitMean([9, 11, 12, 6, 7, 9], 9, 1, 10);
    expect(Math.max(...v)).toBeLessThanOrEqual(10);
    expect(v.reduce((a, b) => a + b, 0) / v.length).toBeCloseTo(9, 9);
  });
});

describe("normalizeOffsets", () => {
  it("centres and caps at ±MAX_OFFSET", () => {
    const o = normalizeOffsets({ att: 6, def: -1 });
    expect(mean(o)).toBeCloseTo(0, 3);
    expect(Math.max(...Object.values(o))).toBeLessThanOrEqual(MAX_OFFSET);
    expect(o.att).toBe(MAX_OFFSET);
  });
});

describe("baseOffsets", () => {
  it("is flat without an estimate or votes", () => {
    expect(baseOffsets({}, null)).toEqual(zeroOffsets());
  });

  it("is flat for an even self-assessment", () => {
    const o = baseOffsets({}, skillPrior([2, 2, 2, 2, 2], "any"));
    expect(Object.values(o).every((v) => Math.abs(v) < 1e-9)).toBe(true);
  });

  it("keeps the shape of the estimate and legacy votes, scaled to level points", () => {
    const prior = skillPrior([0, 0, 3, 0, 0], "any")!; // fit player
    const o = baseOffsets({}, prior);
    expect(mean(o)).toBeCloseTo(0, 3);
    expect(o.sta).toBeGreaterThan(0);
    expect(o.tec).toBeLessThan(0);
    // Legacy votes of 5 in defence pull it up.
    expect(baseOffsets({ def: { sum: 50, count: 10 } }, prior).def).toBeGreaterThan(o.def);
  });
});

describe("matchShifts", () => {
  const n = (raterId: string, skill: Nudge["skill"], step: number): Nudge => ({ raterId, skill, step });

  it("needs two teammates on an axis", () => {
    expect(matchShifts([n("a", "spd", 2)])).toBeNull();
    expect(matchShifts([])).toBeNull();
  });

  it("is zero-sum: speed up means the rest go down a little", () => {
    const s = matchShifts([n("a", "spd", 2), n("b", "spd", 2), n("a", "def", -1), n("b", "def", -1)])!;
    expect(mean(s)).toBeCloseTo(0, 3);
    expect(s.spd).toBeGreaterThan(0);
    expect(s.def).toBeLessThan(0);
    expect(s.spd - s.def).toBeCloseTo(3 * SHIFT_PER_STEP, 3);
  });

  it("is null when every axis moves the same way", () => {
    const all = ["att", "tec", "sta", "def", "pow", "spd"] as const;
    expect(matchShifts(all.flatMap((k) => [n("a", k, 1), n("b", k, 1)]))).toBeNull();
  });
});

describe("appliedShift / currentOffsets", () => {
  it("respects the cap and can be undone exactly", () => {
    const current = offsets({ spd: 2.4, def: -2.4 });
    const shift = offsets({ spd: 0.3, def: -0.3 });
    const applied = appliedShift(current, shift);
    const after = currentOffsets(current, [applied]);
    expect(after.spd).toBeLessThanOrEqual(MAX_OFFSET);
    expect(mean(after)).toBeCloseTo(0, 3);
    expect(currentOffsets(current, [])).toEqual(normalizeOffsets(current));
  });
});

describe("skillBreakdown", () => {
  it("averages exactly the level", () => {
    const b = skillBreakdown(6.5, offsets({ spd: 1.5, def: -1, att: 0.5, pow: -1 }), false)!;
    expect(mean(Object.fromEntries(b.axes.map((a) => [a.skill, a.value])))).toBeCloseTo(6.5, 9);
    expect(b.axes.find((a) => a.skill === "spd")!.display).toBe(80);
  });

  it("still averages the level near the top and bottom of the scale", () => {
    for (const level of [9.8, 1.2]) {
      const b = skillBreakdown(level, offsets({ spd: 2.5, tec: 2.5, def: -2.5, sta: -2.5 }), false)!;
      const values = b.axes.map((a) => a.value);
      expect(Math.max(...values)).toBeLessThanOrEqual(10);
      expect(Math.min(...values)).toBeGreaterThanOrEqual(1);
      expect(values.reduce((a, c) => a + c, 0) / 6).toBeCloseTo(level, 9);
    }
  });

  it("is null without a level", () => {
    expect(skillBreakdown(null, zeroOffsets(), true)).toBeNull();
  });
});
