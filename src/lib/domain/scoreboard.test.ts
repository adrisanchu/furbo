import { describe, expect, it } from "vitest";
import { formatScorer, scorersByTeam, type ScorerRow } from "./scoreboard";

const row = (over: Partial<ScorerRow> & Pick<ScorerRow, "userId" | "team">): ScorerRow => ({
  name: over.userId,
  goals: 0,
  ownGoals: 0,
  superGoals: 0,
  ...over,
});

describe("scorersByTeam", () => {
  it("returns empty sides for an empty line-up or one without goals", () => {
    expect(scorersByTeam([])).toEqual({ A: [], B: [] });
    expect(scorersByTeam([row({ userId: "a", team: "A" })])).toEqual({ A: [], B: [] });
  });

  it("puts scorers on their own side, most goals first, then by name", () => {
    const { A, B } = scorersByTeam([
      row({ userId: "Rubén", team: "A", goals: 1 }),
      row({ userId: "Ana", team: "A", goals: 1 }),
      row({ userId: "Marta", team: "A", goals: 2 }),
      row({ userId: "Dani", team: "B", goals: 1 }),
    ]);
    expect(A.map((s) => s.name)).toEqual(["Marta", "Ana", "Rubén"]);
    expect(B.map((s) => s.name)).toEqual(["Dani"]);
  });

  it("credits own goals to the opposing side, after its regular scorers", () => {
    const { A, B } = scorersByTeam([
      row({ userId: "Sergio", team: "B", ownGoals: 1 }),
      row({ userId: "Marta", team: "A", goals: 1 }),
    ]);
    expect(A).toEqual([
      { userId: "Marta", name: "Marta", goals: 1, superGoals: 0, ownGoal: false },
      { userId: "Sergio", name: "Sergio", goals: 1, superGoals: 0, ownGoal: true },
    ]);
    expect(B).toEqual([]);
  });

  it("lists a player with goals and own goals on both sides", () => {
    const { A, B } = scorersByTeam([row({ userId: "Javi", team: "A", goals: 2, ownGoals: 1, superGoals: 1 })]);
    expect(A).toEqual([{ userId: "Javi", name: "Javi", goals: 2, superGoals: 1, ownGoal: false }]);
    expect(B).toEqual([{ userId: "Javi", name: "Javi", goals: 1, superGoals: 0, ownGoal: true }]);
  });
});

describe("formatScorer", () => {
  it("adds ×N for several goals and marks own goals", () => {
    expect(formatScorer({ userId: "x", name: "Marta R.", goals: 1, superGoals: 0, ownGoal: false })).toBe("Marta R.");
    expect(formatScorer({ userId: "x", name: "Marta R.", goals: 2, superGoals: 1, ownGoal: false })).toBe("Marta R. ×2");
    expect(formatScorer({ userId: "x", name: "Sergio O.", goals: 1, superGoals: 0, ownGoal: true })).toBe("(p.p. Sergio O.)");
    expect(formatScorer({ userId: "x", name: "Sergio O.", goals: 2, superGoals: 0, ownGoal: true })).toBe(
      "(p.p. Sergio O. ×2)",
    );
  });
});
