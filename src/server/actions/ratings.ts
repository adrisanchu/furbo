"use server";

import { and, eq, inArray } from "drizzle-orm";
import { refresh } from "next/cache";
import { db } from "@/db";
import { matches, matchPlayers, playerRatings, playerSkillNudges } from "@/db/schema";
import { areRatingsOpen } from "@/lib/domain/rating-bonus";
import { toHalves } from "@/lib/domain/ratings";
import type { Skill } from "@/lib/domain/skills";
import { rateMatchSchema, type RateMatchInput } from "@/lib/validation/ratings";
import { ActionError, idSchema, runAction } from "../action";
import { requireMember } from "../authz";

/**
 * A member rates the players of a played match (0–10, half points) and,
 * optionally, nudges their skills (−2…+2, reshapes the radar when ratings
 * close). Saving again overwrites; `null` or 0 removes a value and a missing
 * field leaves it as it was. Nobody can rate themselves.
 */
export async function rateMatch(matchId: string, input: RateMatchInput) {
  return runAction(async () => {
    idSchema.parse(matchId);
    const [match] = await db
      .select({
        groupId: matches.groupId,
        status: matches.status,
        resultRecordedAt: matches.resultRecordedAt,
        ratingsClosedAt: matches.ratingsClosedAt,
      })
      .from(matches)
      .where(eq(matches.id, matchId));
    if (!match) throw new ActionError("Ese partido no existe.");
    const { user } = await requireMember(match.groupId);
    if (match.status !== "played") throw new ActionError("Se puede valorar cuando el partido tenga acta.");
    if (!areRatingsOpen(match, new Date())) {
      throw new ActionError("Las notas de este partido ya están cerradas (se puede valorar hasta 48 h después del acta).");
    }

    const { ratings } = rateMatchSchema.parse(input);
    if (ratings.some((r) => r.userId === user.id)) throw new ActionError("No puedes valorarte a ti mismo.");
    const ids = ratings.map((r) => r.userId);
    const played = await db
      .select({ userId: matchPlayers.userId })
      .from(matchPlayers)
      .where(and(eq(matchPlayers.matchId, matchId), inArray(matchPlayers.userId, ids)));
    if (played.length !== ids.length) throw new ActionError("Solo puedes valorar a quienes jugaron el partido.");

    const toSave = ratings.filter((r) => r.score != null);
    const toRemove = ratings.filter((r) => r.score === null).map((r) => r.userId);
    const skillVotes = ratings.flatMap((r) =>
      Object.entries(r.skills ?? {}).map(([skill, step]) => ({ ratedId: r.userId, skill: skill as Skill, step: step || null })),
    );
    await db.transaction(async (tx) => {
      if (toRemove.length) {
        await tx
          .delete(playerRatings)
          .where(
            and(
              eq(playerRatings.matchId, matchId),
              eq(playerRatings.raterId, user.id),
              inArray(playerRatings.ratedId, toRemove),
            ),
          );
      }
      for (const r of toSave) {
        const scoreHalves = toHalves(r.score!);
        await tx
          .insert(playerRatings)
          .values({ matchId, raterId: user.id, ratedId: r.userId, scoreHalves })
          .onConflictDoUpdate({
            target: [playerRatings.matchId, playerRatings.raterId, playerRatings.ratedId],
            set: { scoreHalves, updatedAt: new Date() },
          });
      }
      for (const v of skillVotes) {
        const key = { matchId, raterId: user.id, ratedId: v.ratedId, skill: v.skill };
        if (v.step == null) {
          await tx
            .delete(playerSkillNudges)
            .where(
              and(
                eq(playerSkillNudges.matchId, matchId),
                eq(playerSkillNudges.raterId, user.id),
                eq(playerSkillNudges.ratedId, v.ratedId),
                eq(playerSkillNudges.skill, v.skill),
              ),
            );
        } else {
          await tx
            .insert(playerSkillNudges)
            .values({ ...key, step: v.step })
            .onConflictDoUpdate({
              target: [
                playerSkillNudges.matchId,
                playerSkillNudges.raterId,
                playerSkillNudges.ratedId,
                playerSkillNudges.skill,
              ],
              set: { step: v.step, updatedAt: new Date() },
            });
        }
      }
    });
    refresh();
    return { saved: toSave.length, removed: toRemove.length, skillVotes: skillVotes.length };
  });
}
