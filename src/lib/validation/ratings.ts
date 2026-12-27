import { z } from "zod";
import { isValidRating } from "@/lib/domain/ratings";
import { NUDGE_MAX, NUDGE_MIN, SKILL_KEYS } from "@/lib/domain/skills";

/**
 * Ratings a member gives after a match. Per player, `score` is the 0–10 rating
 * and `skills` the optional relative skill votes (−2…+2, "nudges"). `null` or
 * 0 removes a value; leaving a field out keeps what was saved.
 */
export const rateMatchSchema = z.object({
  ratings: z
    .array(
      z.object({
        userId: z.uuid(),
        score: z
          .number()
          .refine(isValidRating, { message: "La nota va de 0 a 10, de medio en medio punto" })
          .nullable()
          .optional(),
        skills: z
          .partialRecord(
            z.enum(SKILL_KEYS),
            z
              .number()
              .int({ message: "Las habilidades se votan de −2 a +2" })
              .min(NUDGE_MIN, { message: "Las habilidades se votan de −2 a +2" })
              .max(NUDGE_MAX, { message: "Las habilidades se votan de −2 a +2" })
              .nullable(),
          )
          .optional(),
      }),
    )
    .min(1)
    .max(60)
    .refine((r) => new Set(r.map((x) => x.userId)).size === r.length, { message: "Jugador repetido" }),
});

export type RateMatchInput = z.infer<typeof rateMatchSchema>;
