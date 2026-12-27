import "server-only";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { playerSkillNudges, playerSkillShifts, users } from "@/db/schema";
import {
  appliedShift,
  baseOffsets,
  currentOffsets,
  matchShifts,
  MIN_SKILL_VOTES,
  type Offsets,
  type Skill,
  SKILL_WINDOW_MATCHES,
  skillPrior,
  type SkillVoteTotals,
} from "@/lib/domain/skills";
import type { Tx } from "./match-service";

type Executor = typeof db | Tx;

export type PlayerShape = {
  level: number | null;
  offsets: Offsets;
  /** No teammate has reshaped the radar yet (no shifts, legacy votes on < 3 axes). */
  estimated: boolean;
};

/**
 * Each player's radar shape: the starting offsets (self-assessment + legacy
 * 1–5 votes from their last 10 voted matches) plus every applied match shift.
 */
export async function playerShapes(userIds: string[], ex: Executor = db): Promise<Map<string, PlayerShape>> {
  if (!userIds.length) return new Map();
  const ids = sql.join(
    userIds.map((id) => sql`${id}`),
    sql`, `,
  );
  const [legacy, shifts, people] = await Promise.all([
    ex.execute<{ rated_id: string; skill: Skill; sum: number; count: number }>(sql`
      with voted as (
        select v.rated_id, v.match_id,
               row_number() over (partition by v.rated_id order by m.starts_at desc, m.id) as rk
        from (select distinct rated_id, match_id from player_skill_votes where rated_id in (${ids})) v
        join matches m on m.id = v.match_id
      )
      select s.rated_id, s.skill, sum(s.score)::int as sum, count(*)::int as count
      from player_skill_votes s
      join voted w on w.rated_id = s.rated_id and w.match_id = s.match_id and w.rk <= ${SKILL_WINDOW_MATCHES}
      group by s.rated_id, s.skill
    `),
    ex
      .select({
        userId: playerSkillShifts.userId,
        skill: playerSkillShifts.skill,
        delta: sql<number>`sum(${playerSkillShifts.delta})::float8`,
      })
      .from(playerSkillShifts)
      .where(inArray(playerSkillShifts.userId, userIds))
      .groupBy(playerSkillShifts.userId, playerSkillShifts.skill),
    ex
      .select({
        userId: users.id,
        rating: users.rating,
        position: users.preferredPosition,
        // Qualified by hand: in a single-table select Drizzle renders users.id as a
        // bare "id", which would resolve to self_assessments.id here.
        answers: sql<unknown>`(
          select sa.answers from self_assessments sa
          where sa.user_id = "users"."id"
          order by sa.created_at desc limit 1
        )`,
      })
      .from(users)
      .where(inArray(users.id, userIds)),
  ]);
  const totals = new Map<string, SkillVoteTotals>();
  for (const r of legacy.rows) {
    const t = totals.get(r.rated_id) ?? {};
    t[r.skill] = { sum: r.sum, count: r.count };
    totals.set(r.rated_id, t);
  }
  const shifted = new Map<string, Partial<Offsets>>();
  for (const s of shifts) shifted.set(s.userId, { ...shifted.get(s.userId), [s.skill]: Number(s.delta) });

  return new Map(
    people.map((p) => {
      const t = totals.get(p.userId) ?? {};
      const own = shifted.get(p.userId);
      const legacyVoted = Object.values(t).filter((v) => v.count >= MIN_SKILL_VOTES).length;
      return [
        p.userId,
        {
          level: p.rating,
          offsets: currentOffsets(baseOffsets(t, skillPrior(p.answers, p.position)), own ? [own] : []),
          estimated: !own && legacyVoted < 3,
        },
      ];
    }),
  );
}

/**
 * Turns a match's nudges into radar shifts for the given line-up (called when
 * its ratings close, inside that transaction and under the match lock).
 * Self-nudges can't exist (check constraint) but are ignored anyway.
 */
export async function applySkillShifts(tx: Tx, matchId: string, lineup: string[]) {
  if (!lineup.length) return 0;
  const nudges = await tx
    .select({
      ratedId: playerSkillNudges.ratedId,
      raterId: playerSkillNudges.raterId,
      skill: playerSkillNudges.skill,
      step: playerSkillNudges.step,
    })
    .from(playerSkillNudges)
    .where(
      and(
        eq(playerSkillNudges.matchId, matchId),
        ne(playerSkillNudges.raterId, playerSkillNudges.ratedId),
        inArray(playerSkillNudges.ratedId, lineup),
      ),
    );
  const pending = lineup
    .map((userId) => ({ userId, shift: matchShifts(nudges.filter((n) => n.ratedId === userId)) }))
    .filter((p): p is { userId: string; shift: Offsets } => p.shift != null);
  if (!pending.length) return 0;

  const shapes = await playerShapes(
    pending.map((p) => p.userId),
    tx,
  );
  const rows = pending.flatMap(({ userId, shift }) => {
    const applied = appliedShift(shapes.get(userId)!.offsets, shift);
    return (Object.entries(applied) as [Skill, number][])
      .filter(([, delta]) => delta !== 0)
      .map(([skill, delta]) => ({ matchId, userId, skill, delta }));
  });
  if (rows.length) await tx.insert(playerSkillShifts).values(rows).onConflictDoNothing();
  return pending.length;
}
