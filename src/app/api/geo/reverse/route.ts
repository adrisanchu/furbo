import type { NextRequest } from "next/server";
import { getSession } from "@/lib/session";
import { reverseSchema } from "@/lib/validation/geo";
import { reversePlace } from "@/server/photon";

/** Names a pin dropped on the map (signed-in only). */
export async function GET(request: NextRequest) {
  if (!(await getSession())) return Response.json({ error: "No autorizado" }, { status: 401 });
  const parsed = reverseSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return Response.json({ place: null }, { status: 400 });
  const place = await reversePlace(parsed.data);
  return Response.json({ place }, { headers: { "Cache-Control": "private, max-age=3600" } });
}
