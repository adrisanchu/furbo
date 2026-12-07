import type { NextRequest } from "next/server";
import { SPAIN_CENTER } from "@/lib/domain/geo";
import { getSession } from "@/lib/session";
import { placeSearchSchema } from "@/lib/validation/geo";
import { searchPlaces } from "@/server/photon";

/** Place autocomplete for the base / location fields (signed-in only). */
export async function GET(request: NextRequest) {
  if (!(await getSession())) return Response.json({ error: "No autorizado" }, { status: 401 });
  const parsed = placeSearchSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return Response.json({ places: [] }, { status: 400 });
  const { q, lng, lat, zoom } = parsed.data;
  // Without a hint (a new group), lean towards Spain without excluding the rest.
  const bias = lng != null && lat != null ? { lng, lat, zoom: zoom ?? 12 } : { ...SPAIN_CENTER, zoom: 5 };
  const places = await searchPlaces(q, bias);
  return Response.json({ places }, { headers: { "Cache-Control": "private, max-age=3600" } });
}
