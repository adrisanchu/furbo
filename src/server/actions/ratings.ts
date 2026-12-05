"use server";

import { and, eq, inArray } from "drizzle-orm";
import { refresh } from "next/cache";
import { db } from "@/db";
import { matches, matchPlayers, playerRatings, playerSkillVotes } from "@/db/schema";
import { areRatingsOpen } from "@/lib/domain/rating-bonus";
import { toHalves } from "@/lib/domain/ratings";
import type { Skill } from "@/lib/domain/skills";
import { rateMatchSchema, type RateMatchInput } from "@/lib/validation/ratings";
import { ActionError, idSchema, runAction } from "../action";
import { requireMember } from "../authz";

/**
 * A member rates the players of a played match (0–10, half points) and,
 * optionally, votes their skills (1–5, issue #5). Saving again overwrites;
 * `null` removes a value and a missing field leaves it as it was. Nobody can
 * rate themselves.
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
      Object.entries(r.skills ?? {}).map(([skill, score]) => ({ ratedId: r.userId, skill: skill as Skill, score })),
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
        if (v.score == null) {
          await tx
            .delete(playerSkillVotes)
            .where(
              and(
                eq(playerSkillVotes.matchId, matchId),
                eq(playerSkillVotes.raterId, user.id),
                eq(playerSkillVotes.ratedId, v.ratedId),
                eq(playerSkillVotes.skill, v.skill),
              ),
            );
        } else {
          await tx
            .insert(playerSkillVotes)
            .values({ ...key, score: v.score })
            .onConflictDoUpdate({
              target: [playerSkillVotes.matchId, playerSkillVotes.raterId, playerSkillVotes.ratedId, playerSkillVotes.skill],
              set: { score: v.score, updatedAt: new Date() },
            });
        }
      }
    });
    refresh();
    return { saved: toSave.length, removed: toRemove.length, skillVotes: skillVotes.length };
  });
}
