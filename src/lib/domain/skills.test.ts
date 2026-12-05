import { describe, expect, it } from "vitest";
import { aggregateSkills, isValidSkillScore, skillPrior, type SkillVoteTotals } from "./skills";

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
