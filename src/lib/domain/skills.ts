import { isValidAnswers } from "./level";

/**
 * Skills radar (issue #5): six PES-style axes voted 1–5 by teammates after a
 * match. Descriptive only, they never change the level.
 */

export const SKILLS = [
  { key: "att", abbr: "ATA", label: "Ataque" },
  { key: "tec", abbr: "TEC", label: "Técnica" },
  { key: "sta", abbr: "RES", label: "Resistencia" },
  { key: "def", abbr: "DEF", label: "Defensa" },
  { key: "pow", abbr: "POT", label: "Potencia" },
  { key: "spd", abbr: "VEL", label: "Velocidad" },
] as const;

export type Skill = (typeof SKILLS)[number]["key"];
export const SKILL_KEYS = SKILLS.map((s) => s.key) as [Skill, ...Skill[]];

export const SKILL_MIN = 1;
export const SKILL_MAX = 5;
/** Peer votes an axis needs before it stops being an estimate. */
export const MIN_SKILL_VOTES = 3;
/** The self-assessment estimate weighs as much as this many votes per axis. */
export const PRIOR_WEIGHT = 2;
/** Votes come from the player's last N matches with skill votes (current form). */
export const SKILL_WINDOW_MATCHES = 10;

export function isValidSkillScore(n: unknown): n is number {
  return Number.isInteger(n) && (n as number) >= SKILL_MIN && (n as number) <= SKILL_MAX;
}

type Position = "goalkeeper" | "defender" | "midfielder" | "forward" | "any";

const clampSkill = (v: number) => Math.min(SKILL_MAX, Math.max(SKILL_MIN, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Initial guess from the self-assessment (`SELF_ASSESSMENT` in level.ts:
 * experience, frequency, fitness, technique, tactics; 0–3 each) plus the
 * preferred position. Answers map to 1.5–4.5, so a self-report never reaches
 * the extremes; position nudges ±0.5 at most. Null without valid answers.
 */
export function skillPrior(answers: unknown, position: Position): Record<Skill, number> | null {
  if (!isValidAnswers(answers)) return null;
  const [experience, frequency, fitness, technique, tactics] = answers.map((a) => 1.5 + a) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const nudge: Partial<Record<Skill, number>> =
    position === "forward"
      ? { att: 0.5, def: -0.25 }
      : position === "midfielder"
        ? { att: 0.25 }
        : position === "defender"
          ? { def: 0.5, att: -0.25 }
          : position === "goalkeeper"
            ? { def: 0.25, att: -0.5 }
            : {};
  const base: Record<Skill, number> = {
    att: 0.6 * technique + 0.4 * experience,
    tec: 0.8 * technique + 0.2 * experience,
    sta: 0.7 * fitness + 0.3 * frequency,
    def: 0.7 * tactics + 0.3 * experience,
    pow: 0.5 * fitness + 0.5 * experience,
    spd: 0.6 * fitness + 0.4 * frequency,
  };
  return Object.fromEntries(SKILL_KEYS.map((k) => [k, round2(clampSkill(base[k] + (nudge[k] ?? 0)))])) as Record<
    Skill,
    number
  >;
}

export type SkillVoteTotals = Partial<Record<Skill, { sum: number; count: number }>>;

export type SkillAxis = {
  skill: Skill;
  abbr: string;
  label: string;
  /** 1–5, or null when there's neither an estimate nor enough votes. */
  value: number | null;
  /** PES-style 20–100 (value × 20). */
  display: number | null;
  votes: number;
};

export type SkillProfile = {
  axes: SkillAxis[];
  /** Mostly the self-assessment guess: fewer than 3 axes have enough votes. */
  estimated: boolean;
  /** Average of the shown axes, 20–100. */
  overall: number;
};

/**
 * Blends peer votes with the self-assessment estimate, which counts as
 * `PRIOR_WEIGHT` votes per axis and fades as votes arrive. Without an
 * estimate an axis needs `MIN_SKILL_VOTES`. Null (empty state) when fewer
 * than 3 axes can be shown.
 */
export function aggregateSkills(totals: SkillVoteTotals, prior: Record<Skill, number> | null): SkillProfile | null {
  const axes = SKILLS.map(({ key, abbr, label }): SkillAxis => {
    const { sum = 0, count = 0 } = totals[key] ?? {};
    const value = prior
      ? (PRIOR_WEIGHT * prior[key] + sum) / (PRIOR_WEIGHT + count)
      : count >= MIN_SKILL_VOTES
        ? sum / count
        : null;
    return { skill: key, abbr, label, value, display: value == null ? null : Math.round(value * 20), votes: count };
  });
  const shown = axes.filter((a) => a.display != null);
  if (shown.length < 3) return null;
  const voted = axes.filter((a) => a.votes >= MIN_SKILL_VOTES).length;
  return {
    axes,
    estimated: voted < 3,
    overall: Math.round(shown.reduce((s, a) => s + a.display!, 0) / shown.length),
  };
}
