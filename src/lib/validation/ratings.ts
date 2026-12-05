import { z } from "zod";
import { isValidRating } from "@/lib/domain/ratings";
import { isValidSkillScore, SKILL_KEYS } from "@/lib/domain/skills";

/**
 * Ratings a member gives after a match. Per player, `score` is the 0–10 rating
 * and `skills` the optional 1–5 skill votes (issue #5). `null` removes a value;
 * leaving a field out keeps what was saved.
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
            z.number().refine(isValidSkillScore, { message: "Las habilidades van de 1 a 5" }).nullable(),
          )
          .optional(),
      }),
    )
    .min(1)
    .max(60)
    .refine((r) => new Set(r.map((x) => x.userId)).size === r.length, { message: "Jugador repetido" }),
});

export type RateMatchInput = z.infer<typeof rateMatchSchema>;
