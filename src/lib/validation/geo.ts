import { z } from "zod";

/** A point picked from a suggestion or on the map; null = geocode the label on save. */
export const lngLatSchema = z.object({
  lng: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
});

const coord = (min: number, max: number) => z.coerce.number().min(min).max(max);

/** Query string of `/api/geo/buscar`. `lng`/`lat` bias results towards a point. */
export const placeSearchSchema = z.object({
  q: z.string().trim().min(3).max(120),
  lng: coord(-180, 180).optional(),
  lat: coord(-90, 90).optional(),
  zoom: z.coerce.number().int().min(1).max(18).optional(),
  /** `exacto`: an explicit search (button), answered by Nominatim instead of Photon. */
  modo: z.enum(["exacto"]).optional(),
});

/** Query string of `/api/geo/reverse`. */
export const reverseSchema = z.object({ lng: coord(-180, 180), lat: coord(-90, 90) });
