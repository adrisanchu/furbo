import { z } from "zod";
import { NOTIFICATION_KINDS } from "@/lib/domain/notifications";

/** A browser's PushSubscription as JSON (`subscription.toJSON()`). */
export const pushSubscriptionSchema = z.object({
  endpoint: z
    .url()
    .max(1000)
    .refine((u) => u.startsWith("https://"), { message: "Suscripción no válida" }),
  keys: z.object({
    p256dh: z.string().min(16).max(200),
    auth: z.string().min(8).max(100),
  }),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

/** The full set of switches from the profile. */
export const notificationPrefsSchema = z.partialRecord(z.enum(NOTIFICATION_KINDS), z.boolean());
