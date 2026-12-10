import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { sendNotification, setVapidDetails } from "web-push";
import { db } from "@/db";
import { pushSubscriptions, users } from "@/db/schema";
import { isNotificationEnabled, type NotificationKind, type PushPayload } from "@/lib/domain/notifications";

/**
 * Web Push (PRD §10 fase 4). Sends through each browser's push service with
 * our VAPID keys. Without keys (local dev, CI) it only logs, like emails
 * without Resend. Never throws into the caller: a failed notification must
 * not undo a sign-up or a match.
 */

let configured: boolean | null = null;

export function isPushConfigured() {
  if (configured !== null) return configured;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return (configured = false);
  // Push services may contact this address/URL about abuse: https: or mailto: only.
  setVapidDetails(process.env.VAPID_SUBJECT || "https://futgrup.com", publicKey, privateKey);
  return (configured = true);
}

type SendOptions = {
  /** Only players who left this event on (none = always, e.g. the test push). */
  kind?: NotificationKind;
  /** Drop the notification if the device stays offline longer than this. */
  ttlSeconds?: number;
  urgency?: "low" | "normal" | "high";
};

export type PushResult = { devices: number; sent: number; removed: number };

/** Sends `payload` to every device of `userIds` (deduplicated). */
export async function sendPush(userIds: string[], payload: PushPayload, opts: SendOptions = {}): Promise<PushResult> {
  const result: PushResult = { devices: 0, sent: 0, removed: 0 };
  try {
    let ids = [...new Set(userIds)];
    if (!ids.length) return result;
    if (opts.kind) {
      const prefs = await db
        .select({ id: users.id, prefs: users.notificationPrefs })
        .from(users)
        .where(inArray(users.id, ids));
      ids = prefs.filter((p) => isNotificationEnabled(p.prefs, opts.kind!)).map((p) => p.id);
      if (!ids.length) return result;
    }
    const subs = await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, ids));
    result.devices = subs.length;
    if (!subs.length) return result;

    if (!isPushConfigured()) {
      console.info(`[push:dev] ${subs.length} device(s): ${payload.title} — ${payload.body} (${payload.url})`);
      return result;
    }

    const body = JSON.stringify(payload);
    const outcomes = await Promise.allSettled(
      subs.map((s) =>
        sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
          TTL: opts.ttlSeconds ?? 24 * 60 * 60,
          urgency: opts.urgency ?? "normal",
        }),
      ),
    );
    const delivered: string[] = [];
    const gone: string[] = [];
    outcomes.forEach((o, i) => {
      const sub = subs[i]!;
      if (o.status === "fulfilled") return void delivered.push(sub.id);
      const status = (o.reason as { statusCode?: number }).statusCode;
      // 404/410: the browser dropped this subscription (uninstalled, permission revoked…).
      if (status === 404 || status === 410) gone.push(sub.id);
      else console.warn(`[push] ${status ?? "error"} for a device of user ${sub.userId}:`, (o.reason as Error).message);
    });
    if (delivered.length) {
      await db.update(pushSubscriptions).set({ lastUsedAt: sql`now()` }).where(inArray(pushSubscriptions.id, delivered));
    }
    if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone));
    result.sent = delivered.length;
    result.removed = gone.length;
  } catch (err) {
    console.error("[push] send failed:", err);
  }
  return result;
}

/** Devices where this player has notifications on. */
export async function pushDeviceCount(userId: string) {
  return db.$count(pushSubscriptions, eq(pushSubscriptions.userId, userId));
}

/** Drops one device of one player (sign-out, "Desactivar"). */
export async function removePushDevice(userId: string, endpoint: string) {
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
}
