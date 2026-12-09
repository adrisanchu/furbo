import type { NextRequest } from "next/server";
import { SPAIN_CENTER } from "@/lib/domain/geo";
import { getSession } from "@/lib/session";
import { placeSearchSchema } from "@/lib/validation/geo";
import { searchNominatim } from "@/server/geocode";
import { searchPlaces } from "@/server/photon";

/**
 * Place autocomplete for the base / location fields and the zone search
 * (signed-in only). 503 + `unavailable` when the provider is down, so the UI
 * can tell that apart from "no results".
 */
export async function GET(request: NextRequest) {
  if (!(await getSession())) return Response.json({ error: "No autorizado" }, { status: 401 });
  const parsed = placeSearchSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return Response.json({ places: [] }, { status: 400 });
  const { q, lng, lat, zoom, modo } = parsed.data;
  const cache = { "Cache-Control": "private, max-age=3600" };
  if (modo === "exacto") {
    const places = await searchNominatim(q);
    return places
      ? Response.json({ places }, { headers: cache })
      : Response.json({ places: [], unavailable: true }, { status: 503 });
  }
  // Without a hint (a new group), lean towards Spain without excluding the rest.
  const bias = lng != null && lat != null ? { lng, lat, zoom: zoom ?? 12 } : { ...SPAIN_CENTER, zoom: 5 };
  const result = await searchPlaces(q, bias);
  return result.ok
    ? Response.json({ places: result.places }, { headers: cache })
    : Response.json({ places: [], unavailable: true }, { status: 503 });
}
