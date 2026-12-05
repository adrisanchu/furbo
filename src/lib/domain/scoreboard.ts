/**
 * Match scoreboard (issue #4): who scored for each side, built from the line-up
 * counts in `match_players` (no minutes, no goal events).
 */

export type Team = "A" | "B";

export type ScorerRow = {
  userId: string;
  /** Display name, already shortened by the caller (`shortName`). */
  name: string;
  team: Team;
  goals: number;
  ownGoals: number;
  superGoals: number;
};

export type Scorer = {
  userId: string;
  name: string;
  /** Goals, or own goals when `ownGoal` is true. */
  goals: number;
  /** Golazos among `goals` (always 0 for own goals). */
  superGoals: number;
  ownGoal: boolean;
};

const other = (t: Team): Team => (t === "A" ? "B" : "A");

/**
 * Scorers per side. Own goals count for the opposing side, so a player with
 * both goals and own goals appears once on each side. Regular scorers come
 * first (most goals first, then by name), own goals last.
 */
export function scorersByTeam(rows: readonly ScorerRow[]): Record<Team, Scorer[]> {
  const sides: Record<Team, Scorer[]> = { A: [], B: [] };
  for (const r of rows) {
    if (r.goals > 0) {
      sides[r.team].push({ userId: r.userId, name: r.name, goals: r.goals, superGoals: r.superGoals, ownGoal: false });
    }
    if (r.ownGoals > 0) {
      sides[other(r.team)].push({ userId: r.userId, name: r.name, goals: r.ownGoals, superGoals: 0, ownGoal: true });
    }
  }
  const order = (a: Scorer, b: Scorer) =>
    Number(a.ownGoal) - Number(b.ownGoal) || b.goals - a.goals || a.name.localeCompare(b.name, "es");
  sides.A.sort(order);
  sides.B.sort(order);
  return sides;
}

/** "Marta R.", "Marta R. ×2", "(p.p. Sergio O.)", "(p.p. Sergio O. ×2)". */
export function formatScorer(s: Scorer): string {
  const label = s.goals > 1 ? `${s.name} ×${s.goals}` : s.name;
  return s.ownGoal ? `(p.p. ${label})` : label;
}
