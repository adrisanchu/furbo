import "server-only";
import { and, eq, gt, inArray, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { groupMembers, groups, matches, matchSignups, notificationsSent } from "@/db/schema";
import {
  matchReminderPush,
  newMatchPush,
  paymentPendingPush,
  paymentReminderDue,
  PAYMENT_REMINDER_WINDOW_MS,
  reminderDue,
  REMINDER_BEFORE_MS,
  signupClosingDue,
  signupClosingPush,
  SIGNUP_CLOSING_BEFORE_MS,
  waitlistPromotedPush,
  type NotificationKind,
} from "@/lib/domain/notifications";
import { sendPush } from "./push";

/**
 * Who gets which push notification (PRD §10 fase 4). Immediate events are
 * called right after the change (via `after()`); timed ones by
 * `sendDueNotifications()` from the cron endpoint every ~15 minutes.
 * Rules and copy live in lib/domain/notifications.ts.
 */

const HOUR = 3_600_000;
const ttlUntil = (d: Date, now = new Date()) => Math.max(60, Math.round((d.getTime() - now.getTime()) / 1000));

/** Players with at least one device: nobody else can be notified. */
const hasDevice = (userId: unknown) =>
  sql`exists (select 1 from push_subscriptions p where p.user_id = ${userId})`;
const notSent = (userId: unknown, matchId: unknown, kind: NotificationKind) =>
  sql`not exists (select 1 from notifications_sent n where n.user_id = ${userId} and n.match_id = ${matchId} and n.kind = ${kind})`;

async function matchInfo(matchId: string) {
  const [m] = await db
    .select({
      id: matches.id,
      groupId: matches.groupId,
      groupName: groups.name,
      startsAt: matches.startsAt,
      locationLabel: matches.locationLabel,
      signupDeadline: matches.signupDeadline,
    })
    .from(matches)
    .innerJoin(groups, eq(groups.id, matches.groupId))
    .where(eq(matches.id, matchId));
  return m ?? null;
}

/** "¡Tienes plaza!" to whoever moved up from the waitlist. */
export async function notifyWaitlistPromoted(matchId: string, userId: string) {
  const m = await matchInfo(matchId);
  if (!m) return;
  await sendPush([userId], waitlistPromotedPush(m), {
    kind: "waitlist_promoted",
    ttlSeconds: ttlUntil(m.startsAt),
    urgency: "high",
  });
}

/** "Nuevo partido en …" to the group's active members, except whoever convened it. */
export async function notifyNewMatch(matchId: string, creatorId: string) {
  const m = await matchInfo(matchId);
  if (!m) return;
  const members = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(
      and(eq(groupMembers.groupId, m.groupId), eq(groupMembers.status, "active"), ne(groupMembers.userId, creatorId)),
    );
  await sendPush(
    members.map((r) => r.userId),
    newMatchPush(m),
    { kind: "new_match", ttlSeconds: ttlUntil(m.signupDeadline) },
  );
}

/**
 * Records (player, match) pairs as sent for `kind` and returns only the newly
 * recorded ones: two overlapping runs can never notify the same thing twice.
 */
async function claim(kind: NotificationKind, pairs: { userId: string; matchId: string }[]) {
  if (!pairs.length) return [];
  const claimed = await db
    .insert(notificationsSent)
    .values(pairs.map((p) => ({ ...p, kind })))
    .onConflictDoNothing()
    .returning({ userId: notificationsSent.userId, matchId: notificationsSent.matchId });
  return claimed;
}

/** Sends one push per claimed player of each match, grouped by match. */
async function sendClaimed<T extends { matchId: string; userId: string }>(
  kind: NotificationKind,
  rows: T[],
  build: (row: T) => { payload: Parameters<typeof sendPush>[1]; ttlSeconds: number },
) {
  const claimed = await claim(
    kind,
    rows.map((r) => ({ userId: r.userId, matchId: r.matchId })),
  );
  const ok = new Set(claimed.map((c) => `${c.userId}:${c.matchId}`));
  let sent = 0;
  for (const row of rows) {
    if (!ok.has(`${row.userId}:${row.matchId}`)) continue;
    const { payload, ttlSeconds } = build(row);
    const result = await sendPush([row.userId], payload, { kind, ttlSeconds });
    sent += result.sent;
  }
  return { players: ok.size, sent };
}

/** Confirmed players of matches starting within the reminder window. */
async function sendReminders(now: Date) {
  const rows = await db
    .select({
      matchId: matches.id,
      userId: matchSignups.userId,
      groupName: groups.name,
      startsAt: matches.startsAt,
      locationLabel: matches.locationLabel,
    })
    .from(matches)
    .innerJoin(groups, eq(groups.id, matches.groupId))
    .innerJoin(matchSignups, eq(matchSignups.matchId, matches.id))
    .where(
      and(
        inArray(matches.status, ["open", "closed"]),
        gt(matches.startsAt, now),
        lte(matches.startsAt, new Date(now.getTime() + REMINDER_BEFORE_MS)),
        eq(matchSignups.status, "confirmed"),
        hasDevice(matchSignups.userId),
        notSent(matchSignups.userId, matches.id, "match_reminder"),
      ),
    );
  const due = rows.filter((r) => reminderDue(r.startsAt, now));
  return sendClaimed("match_reminder", due, (r) => ({
    payload: matchReminderPush({ id: r.matchId, ...r }, now),
    ttlSeconds: ttlUntil(r.startsAt, now),
  }));
}

/** Active members who haven't answered an open match whose sign-ups close soon. */
async function sendSignupClosing(now: Date) {
  const rows = await db
    .select({
      matchId: matches.id,
      userId: groupMembers.userId,
      groupName: groups.name,
      startsAt: matches.startsAt,
      locationLabel: matches.locationLabel,
      signupDeadline: matches.signupDeadline,
      createdAt: matches.createdAt,
      maxPlayers: matches.maxPlayers,
      confirmed: sql<number>`(
        select count(*)::int from match_signups s2 where s2.match_id = ${matches.id} and s2.status = 'confirmed'
      )`,
    })
    .from(matches)
    .innerJoin(groups, eq(groups.id, matches.groupId))
    .innerJoin(groupMembers, and(eq(groupMembers.groupId, matches.groupId), eq(groupMembers.status, "active")))
    .where(
      and(
        eq(matches.status, "open"),
        gt(matches.signupDeadline, now),
        lte(matches.signupDeadline, new Date(now.getTime() + SIGNUP_CLOSING_BEFORE_MS)),
        sql`not exists (select 1 from match_signups s where s.match_id = ${matches.id} and s.user_id = ${groupMembers.userId})`,
        hasDevice(groupMembers.userId),
        notSent(groupMembers.userId, matches.id, "signup_closing"),
      ),
    );
  const due = rows.filter((r) => signupClosingDue(r, now));
  return sendClaimed("signup_closing", due, (r) => ({
    payload: signupClosingPush({ id: r.matchId, ...r, spotsLeft: r.maxPlayers - r.confirmed }, now),
    ttlSeconds: ttlUntil(r.signupDeadline, now),
  }));
}

/** Players who still owe their share of a recently played match. */
async function sendPaymentReminders(now: Date) {
  const rows = await db
    .select({
      matchId: matches.id,
      userId: matchSignups.userId,
      groupName: groups.name,
      startsAt: matches.startsAt,
      locationLabel: matches.locationLabel,
      amountDueCents: matchSignups.amountDueCents,
    })
    .from(matches)
    .innerJoin(groups, eq(groups.id, matches.groupId))
    .innerJoin(matchSignups, eq(matchSignups.matchId, matches.id))
    .where(
      and(
        eq(matches.status, "played"),
        // A superset of the domain window (the next morning + 3 days); filtered below.
        gt(matches.startsAt, new Date(now.getTime() - PAYMENT_REMINDER_WINDOW_MS - 48 * HOUR)),
        lte(matches.startsAt, new Date(now.getTime() - 6 * HOUR)),
        gt(matchSignups.amountDueCents, 0),
        eq(matchSignups.paid, false),
        hasDevice(matchSignups.userId),
        notSent(matchSignups.userId, matches.id, "payment_pending"),
      ),
    );
  const due = rows.filter((r) => paymentReminderDue(r.startsAt, now));
  return sendClaimed("payment_pending", due, (r) => ({
    payload: paymentPendingPush({ id: r.matchId, ...r, amountDueCents: r.amountDueCents ?? 0 }, now),
    ttlSeconds: 12 * 3600,
  }));
}

/** Everything due now. Safe to call as often as wanted (each notification goes out once). */
export async function sendDueNotifications(now = new Date()) {
  const [reminders, signupClosing, payments] = await Promise.all([
    sendReminders(now),
    sendSignupClosing(now),
    sendPaymentReminders(now),
  ]);
  return { reminders, signupClosing, payments };
}
