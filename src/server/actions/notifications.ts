"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { pushSubscriptions, users } from "@/db/schema";
import { TEST_PUSH } from "@/lib/domain/notifications";
import { requireUser } from "@/lib/session";
import { notificationPrefsSchema, pushSubscriptionSchema } from "@/lib/validation/notifications";
import { ActionError, runAction } from "../action";
import { removePushDevice, sendPush } from "../push";

/** Turns notifications on for this browser. A device shared after a sign-out moves to the new player. */
export async function savePushSubscription(input: unknown, userAgent?: string) {
  return runAction(async () => {
    const user = await requireUser();
    const sub = pushSubscriptionSchema.parse(input);
    const values = {
      userId: user.id,
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
      userAgent: userAgent?.slice(0, 300) ?? null,
    };
    await db
      .insert(pushSubscriptions)
      .values(values)
      // Re-saved on every profile visit: keep the dates, only (re)link the device and keys.
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { userId: values.userId, p256dh: values.p256dh, auth: values.auth, userAgent: values.userAgent },
      });
    refresh();
    return null;
  });
}

/** Turns notifications off for this browser (also called before signing out). */
export async function removePushSubscription(endpoint: string) {
  return runAction(async () => {
    const user = await requireUser();
    await removePushDevice(user.id, z.string().max(1000).parse(endpoint));
    refresh();
    return null;
  });
}

export async function updateNotificationPrefs(input: unknown) {
  return runAction(async () => {
    const user = await requireUser();
    const prefs = notificationPrefsSchema.parse(input);
    await db.update(users).set({ notificationPrefs: prefs }).where(eq(users.id, user.id));
    return null;
  });
}

/** "Enviar prueba": to every device of the player. */
export async function sendTestPush() {
  return runAction(async () => {
    const user = await requireUser();
    const result = await sendPush([user.id], TEST_PUSH, { ttlSeconds: 60, urgency: "high" });
    if (!result.devices) throw new ActionError("No tienes ningún dispositivo con las notificaciones activadas.");
    return result;
  });
}
