"use server";

import { and, count, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { after } from "next/server";
import { db } from "@/db";
import type { LngLat } from "@/db/geography";
import { groups, matches, matchSignups } from "@/db/schema";
import { matchFormSchema, toMatchValues, type MatchFormValues } from "@/lib/validation/match";
import { matchReportSchema, type MatchReportInput } from "@/lib/validation/report";
import { ActionError, idSchema, runAction } from "../action";
import { requireAdmin, requireMember } from "../authz";
import { geocode } from "../geocode";
import * as service from "../match-service";
import { notifyNewMatch } from "../notification-service";
import { saveMatchReport as saveReport } from "../report-service";

async function groupIdOf(matchId: string) {
  idSchema.parse(matchId);
  const [m] = await db.select({ groupId: matches.groupId }).from(matches).where(eq(matches.id, matchId));
  if (!m) throw new ActionError("Ese partido no existe.");
  return m.groupId;
}

/**
 * Where a match is played: a point picked in the form wins; an empty label
 * (or the base's) means the group base; any other label is geocoded.
 */
async function resolveLocation(groupId: string, label: string, point: LngLat | null) {
  const [group] = await db
    .select({ baseLabel: groups.baseLabel, baseLocation: groups.baseLocation })
    .from(groups)
    .where(eq(groups.id, groupId));
  if (point) return { locationLabel: label || group!.baseLabel, location: point };
  if (!label || label === group!.baseLabel) {
    return { locationLabel: group!.baseLabel, location: group!.baseLocation };
  }
  const geo = await geocode(label);
  return { locationLabel: label, location: geo?.location ?? null };
}

export async function createMatch(groupId: string, input: MatchFormValues) {
  return runAction(async () => {
    idSchema.parse(groupId);
    const { user } = await requireAdmin(groupId);
    const parsed = matchFormSchema.parse(input);
    const values = toMatchValues(parsed);
    const now = new Date();
    if (values.startsAt <= now) throw new ActionError("El partido tiene que ser en el futuro.");
    if (values.signupDeadline <= now) throw new ActionError("La fecha límite de inscripción ya ha pasado.");
    const location = await resolveLocation(groupId, values.locationLabel, parsed.locationPoint);
    const [match] = await db
      .insert(matches)
      .values({ ...values, ...location, groupId, createdBy: user.id })
      .returning({ id: matches.id });
    after(() => notifyNewMatch(match!.id, user.id));
    return { id: match!.id };
  });
}

export async function updateMatch(matchId: string, input: MatchFormValues) {
  return runAction(async () => {
    const groupId = await groupIdOf(matchId);
    await requireAdmin(groupId);
    const parsed = matchFormSchema.parse(input);
    const values = toMatchValues(parsed);
    const [current] = await db.select().from(matches).where(eq(matches.id, matchId));
    if (!current) throw new ActionError("Ese partido no existe.");
    if (current.status !== "open" && current.status !== "closed") {
      throw new ActionError("Este partido ya no se puede editar.");
    }

    // An empty label goes back to the group base, so it's always resolved.
    const unchanged = !parsed.locationPoint && values.locationLabel !== "" && values.locationLabel === current.locationLabel;
    const location = unchanged
      ? { locationLabel: current.locationLabel, location: current.location }
      : await resolveLocation(groupId, values.locationLabel, parsed.locationPoint);
    const schedule = { startsAt: values.startsAt, durationMin: values.durationMin, ...location };

    if (current.status === "closed") {
      // Shares are fixed: only time and place can change.
      const moneyOrSpotsChanged =
        values.courtPriceCents !== current.courtPriceCents ||
        values.maxPlayers !== current.maxPlayers ||
        values.minPlayers !== current.minPlayers ||
        values.format !== current.format;
      if (moneyOrSpotsChanged) {
        throw new ActionError("La inscripción está cerrada: solo puedes cambiar la fecha, la duración o el lugar.");
      }
      await db.update(matches).set(schedule).where(eq(matches.id, matchId));
      refresh();
      return null;
    }

    const [{ confirmed }] = await db
      .select({ confirmed: count() })
      .from(matchSignups)
      .where(and(eq(matchSignups.matchId, matchId), eq(matchSignups.status, "confirmed")));
    if (values.maxPlayers < confirmed) {
      throw new ActionError(`Ya hay ${confirmed} apuntados: no puedes dejar menos plazas.`);
    }
    await db
      .update(matches)
      .set({
        ...schedule,
        format: values.format,
        maxPlayers: values.maxPlayers,
        minPlayers: values.minPlayers,
        courtPriceCents: values.courtPriceCents,
        signupDeadline: values.signupDeadline,
      })
      .where(eq(matches.id, matchId));
    if (values.maxPlayers === confirmed) await service.closeMatchNow(matchId);
    refresh();
    return null;
  });
}

export async function joinMatch(matchId: string) {
  return runAction(async () => {
    const groupId = await groupIdOf(matchId);
    const { user } = await requireMember(groupId);
    const outcome = await service.joinMatch(matchId, user.id);
    refresh();
    return outcome;
  });
}

export async function leaveMatch(matchId: string) {
  return runAction(async () => {
    const groupId = await groupIdOf(matchId);
    const { user } = await requireMember(groupId);
    const outcome = await service.leaveMatch(matchId, user.id);
    refresh();
    return outcome;
  });
}

export async function closeMatch(matchId: string) {
  return runAction(async () => {
    const groupId = await groupIdOf(matchId);
    await requireAdmin(groupId);
    const result = await service.closeMatchNow(matchId);
    refresh();
    return { belowMinimum: result.belowMinimum };
  });
}

export async function cancelMatch(matchId: string) {
  return runAction(async () => {
    const groupId = await groupIdOf(matchId);
    await requireAdmin(groupId);
    await service.cancelMatch(matchId);
    refresh();
    return null;
  });
}

export async function setPaid(matchId: string, userId: string, paid: boolean) {
  return runAction(async () => {
    idSchema.parse(userId);
    const groupId = await groupIdOf(matchId);
    await requireAdmin(groupId);
    const result = await service.setPaid(matchId, userId, paid);
    refresh();
    return result;
  });
}

/** Admin: planned line-up (no result) or the final report with score and stats. */
export async function saveMatchReport(matchId: string, input: MatchReportInput) {
  return runAction(async () => {
    const groupId = await groupIdOf(matchId);
    const { user } = await requireAdmin(groupId);
    const report = matchReportSchema.parse(input);
    const outcome = await saveReport(matchId, user.id, report);
    refresh();
    return {
      played: outcome.played,
      corrected: outcome.corrected,
      players: outcome.changes.length,
      resplit: outcome.resplit,
    };
  });
}
