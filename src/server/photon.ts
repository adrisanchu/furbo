import "server-only";
import type { LngLat } from "@/db/geography";
import { formatPhotonResults, type Place } from "@/lib/domain/geo";
import { GEO_USER_AGENT } from "./geocode";

/**
 * Place suggestions from Photon (Komoot's public instance, OSM data). Called
 * only through our signed-in proxy (`/api/geo/*`), so players' IPs never
 * reach a third party. Answers are cached for a day in Next's fetch cache to
 * spare the public instance. The public instance is free and sometimes slow
 * or down: failures come back as `{ ok: false }` so the UI can say so (and
 * offer an explicit Nominatim search) instead of "no results".
 */

const PHOTON_URL = "https://photon.komoot.io";

export type SearchBias = LngLat & {
  /** Photon's map zoom for the bias: higher = stronger preference for nearby places. */
  zoom: number;
};

export type PlaceResults = { ok: true; places: Place[] } | { ok: false };

async function photon(path: "/api/" | "/reverse", params: Record<string, string>): Promise<PlaceResults> {
  const url = new URL(path, PHOTON_URL);
  // `lang=default` keeps the local (Spanish) names; the public instance only
  // translates to en/de/fr.
  url.search = new URLSearchParams({ ...params, lang: "default" }).toString();
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": GEO_USER_AGENT },
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 86400 },
    });
    if (!res.ok) {
      console.warn(`[photon] ${path} answered ${res.status}`);
      return { ok: false };
    }
    return { ok: true, places: formatPhotonResults(await res.json()) };
  } catch (err) {
    console.warn("[photon] unreachable:", (err as Error).message);
    return { ok: false };
  }
}

export function searchPlaces(query: string, bias?: SearchBias) {
  return photon("/api/", {
    q: query,
    limit: "6",
    ...(bias && { lat: bias.lat.toFixed(4), lon: bias.lng.toFixed(4), zoom: String(bias.zoom) }),
  });
}

/** The closest named place to a point, for pins dropped on the map. */
export async function reversePlace({ lng, lat }: LngLat): Promise<Place | null> {
  const result = await photon("/reverse", { lat: lat.toFixed(5), lon: lng.toFixed(5), limit: "1" });
  return result.ok ? (result.places[0] ?? null) : null;
}
