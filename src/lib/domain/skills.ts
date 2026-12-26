import { clampRating, isValidAnswers, MAX_RATING, MIN_RATING, toDisplayLevel } from "./level";

/**
 * Skills radar (issue #5): six PES-style axes that break the level down.
 *
 *   axis = level + offset[skill],   Σ offsets = 0
 *
 * so the radar's average is always the player's level. The level itself only
 * moves with results (Elo) and match notes (bonus). Teammates reshape the
 * radar with relative votes after a match (−2…+2 per skill, "nudges"), which
 * become a zero-sum shift once ratings close. The starting shape comes from
 * the self-assessment blended with the absolute 1–5 votes of the first
 * version of the radar (`aggregateSkills`, kept for that).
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

// ---------------------------------------------------------------------------
// Offsets model: the radar as a breakdown of the level.

export type Offsets = Record<Skill, number>;

/** No axis strays further than this from the level (25 display points). */
export const MAX_OFFSET = 2.5;
/** Legacy 1–5 votes span 4 points; the level spans 9. */
export const LEGACY_SCALE = 2.25;
/** Level points one nudge step moves an axis (≈1.5 display points). */
export const SHIFT_PER_STEP = 0.15;
/** Teammates who must nudge an axis in a match for it to move. */
export const MIN_NUDGERS = 2;
export const NUDGE_MIN = -2;
export const NUDGE_MAX = 2;

export function isValidNudge(n: unknown): n is number {
  return Number.isInteger(n) && (n as number) >= NUDGE_MIN && (n as number) <= NUDGE_MAX && n !== 0;
}

const EPS = 1e-9;
const round4 = (v: number) => Math.round(v * 1e4) / 1e4;

export function zeroOffsets(): Offsets {
  return Object.fromEntries(SKILL_KEYS.map((k) => [k, 0])) as Offsets;
}

/**
 * Clamps `values` to [lo, hi] while keeping their mean at `target`
 * (water-filling: whatever a clamped value loses is spread over the others).
 * `target` must be within [lo, hi].
 */
export function fitMean(values: number[], target: number, lo: number, hi: number): number[] {
  const n = values.length;
  if (!n) return [];
  const mean = values.reduce((a, b) => a + b, 0) / n;
  let v = values.map((x) => Math.min(hi, Math.max(lo, x + target - mean)));
  for (let i = 0; i < n * 2; i++) {
    const deficit = target * n - v.reduce((a, b) => a + b, 0);
    if (Math.abs(deficit) < EPS) break;
    const free = v.map((x, j) => (deficit > 0 ? x < hi - EPS : x > lo + EPS) ? j : -1).filter((j) => j >= 0);
    if (!free.length) break;
    const each = deficit / free.length;
    v = v.map((x, j) => (free.includes(j) ? Math.min(hi, Math.max(lo, x + each)) : x));
  }
  return v;
}

function fromList(list: number[]): Offsets {
  return Object.fromEntries(SKILL_KEYS.map((k, i) => [k, list[i]!])) as Offsets;
}

const toList = (o: Partial<Offsets>) => SKILL_KEYS.map((k) => o[k] ?? 0);

/** Zero-sum and within ±MAX_OFFSET. */
export function normalizeOffsets(o: Partial<Offsets>): Offsets {
  return fromList(fitMean(toList(o), 0, -MAX_OFFSET, MAX_OFFSET).map(round4));
}

/**
 * Starting shape: the self-assessment estimate blended with legacy 1–5 votes,
 * centred on its own mean and scaled to level points. Axes with nothing to go
 * on sit at the level. Flat (all zero) without an estimate or enough votes.
 */
export function baseOffsets(totals: SkillVoteTotals, prior: Record<Skill, number> | null): Offsets {
  const blend = aggregateSkills(totals, prior);
  if (!blend) return zeroOffsets();
  const shown = blend.axes.filter((a) => a.value != null);
  const mean = shown.reduce((s, a) => s + a.value!, 0) / shown.length;
  return normalizeOffsets(
    Object.fromEntries(blend.axes.map((a) => [a.skill, a.value == null ? 0 : (a.value - mean) * LEGACY_SCALE])),
  );
}

export type Nudge = { raterId: string; skill: Skill; step: number };

/**
 * One match's teammate nudges for a player → a zero-sum shift. An axis moves
 * only if at least `MIN_NUDGERS` teammates nudged it, by the mean step ×
 * `SHIFT_PER_STEP`; the result is centred so the level is untouched. Null
 * when nothing qualifies.
 */
export function matchShifts(nudges: Nudge[]): Offsets | null {
  const raw = SKILL_KEYS.map((k) => {
    const steps = nudges.filter((n) => n.skill === k && isValidNudge(n.step));
    const raters = new Set(steps.map((n) => n.raterId)).size;
    return raters >= MIN_NUDGERS ? (steps.reduce((a, n) => a + n.step, 0) / steps.length) * SHIFT_PER_STEP : 0;
  });
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
  const centred = raw.map((v) => round4(v - mean));
  return centred.every((v) => Math.abs(v) < EPS) ? null : fromList(centred);
}

/**
 * The shift actually applied to `current` offsets once the ±MAX_OFFSET cap is
 * respected (stored, so a report correction can take it back exactly).
 */
export function appliedShift(current: Offsets, shift: Offsets): Offsets {
  const next = normalizeOffsets(fromList(toList(current).map((v, i) => v + toList(shift)[i]!)));
  return fromList(toList(next).map((v, i) => round4(v - toList(current)[i]!)));
}

/** Current offsets: the starting shape plus every applied match shift. */
export function currentOffsets(base: Offsets, shifts: Partial<Offsets>[]): Offsets {
  return normalizeOffsets(
    fromList(toList(base).map((v, i) => v + shifts.reduce((s, sh) => s + toList(sh)[i]!, 0))),
  );
}

/** Axis values on the level scale: their mean is exactly the level, within 1–10. */
export function skillValues(level: number, offsets: Offsets): Offsets {
  const target = clampRating(level);
  return fromList(
    fitMean(
      toList(offsets).map((o) => target + o),
      target,
      MIN_RATING,
      MAX_RATING,
    ),
  );
}

export type SkillBreakdownAxis = {
  skill: Skill;
  abbr: string;
  label: string;
  /** 1.0–10.0, like the stored level. */
  value: number;
  /** 10–100, like the shown level. */
  display: number;
};

export type SkillBreakdown = {
  /** The player's level (1.0–10.0): the radar's average. */
  level: number;
  axes: SkillBreakdownAxis[];
  /** Shape still from the self-assessment: no teammate votes yet. */
  estimated: boolean;
};

export function skillBreakdown(level: number | null, offsets: Offsets, estimated: boolean): SkillBreakdown | null {
  if (level == null) return null;
  const values = skillValues(level, offsets);
  return {
    level,
    estimated,
    axes: SKILLS.map(({ key, abbr, label }) => ({
      skill: key,
      abbr,
      label,
      value: values[key],
      display: toDisplayLevel(values[key]),
    })),
  };
}
