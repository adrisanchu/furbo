import { z } from "zod";
import { fromDisplayLevel, MAX_DISPLAY_LEVEL, MIN_DISPLAY_LEVEL } from "@/lib/domain/level";
import { parseEurosToCents } from "@/lib/domain/money";
import { lngLatSchema } from "./geo";

/**
 * Group form (PRD §5.2). Values are strings as typed; `toGroupValues` converts
 * them (the base point is resolved by the action).
 */
export const groupFormSchema = z.object({
  name: z.string().trim().min(2, "Ponle un nombre de al menos 2 letras").max(60, "Máximo 60 caracteres"),
  description: z.string().trim().max(280, "Máximo 280 caracteres"),
  visibility: z.enum(["public", "private"]),
  baseLabel: z
    .string()
    .trim()
    .min(3, "Indica dónde jugáis: campo, dirección o barrio")
    .max(160, "Máximo 160 caracteres"),
  /** Picked from a suggestion or on the map; null = geocode `baseLabel` on save. */
  basePoint: lngLatSchema.nullable(),
  /** Shown on the 10–100 level scale; stored as 1.0–10.0 by `toGroupValues`. */
  referenceRating: z
    .string()
    .trim()
    .refine((v) => /^\d{2,3}$/.test(v) && Number(v) >= MIN_DISPLAY_LEVEL && Number(v) <= MAX_DISPLAY_LEVEL, {
      message: `Un número entre ${MIN_DISPLAY_LEVEL} y ${MAX_DISPLAY_LEVEL}`,
    }),
  defaultFormat: z.enum(["f5", "f7", "f11"]),
  defaultCourtPrice: z
    .string()
    .trim()
    .refine((v) => v === "" || parseEurosToCents(v) !== null, { message: "Precio no válido (p. ej. 50 o 49,50)" }),
  whatsappUrl: z
    .string()
    .trim()
    .refine((v) => v === "" || /^https:\/\/[^\s]+$/.test(v), { message: "Pega el enlace completo (https://…)" }),
});

export type GroupFormValues = z.infer<typeof groupFormSchema>;

export const EMPTY_GROUP: GroupFormValues = {
  name: "",
  description: "",
  visibility: "public",
  baseLabel: "",
  basePoint: null,
  referenceRating: "50",
  defaultFormat: "f7",
  defaultCourtPrice: "",
  whatsappUrl: "",
};

export function toGroupValues(values: GroupFormValues) {
  return {
    name: values.name,
    description: values.description || null,
    visibility: values.visibility,
    baseLabel: values.baseLabel,
    referenceRating: fromDisplayLevel(Number(values.referenceRating)),
    defaultFormat: values.defaultFormat,
    defaultCourtPriceCents: values.defaultCourtPrice ? parseEurosToCents(values.defaultCourtPrice) : null,
    whatsappUrl: values.whatsappUrl || null,
  };
}

export const inviteLinkSchema = z.object({
  expiresInDays: z.enum(["", "1", "7", "30"]),
  maxUses: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 500), {
      message: "Entre 1 y 500, o vacío para ilimitado",
    }),
});

export const emailInviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Introduce un email válido")),
});
