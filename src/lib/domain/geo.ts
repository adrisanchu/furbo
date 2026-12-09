import type { LngLat } from "@/db/geography";

/**
 * Place suggestions (Photon / Komoot, OpenStreetMap data) for group bases and
 * match locations. Pure helpers shared by the server proxy and the forms.
 */

/** A GeoJSON feature as returned by Photon's /api and /reverse. */
export type PhotonFeature = {
  geometry?: { type?: string; coordinates?: unknown };
  properties?: {
    osm_type?: string;
    osm_id?: number;
    type?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    locality?: string;
    district?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
    countrycode?: string;
  };
};

export type Place = LngLat & {
  id: string;
  /** Main line: venue name, street + number or town. */
  title: string;
  /** Second line: street and town, region outside cities, country abroad. */
  subtitle: string;
  /** What gets saved as the base / match location label. */
  label: string;
};

/** Same limit as `baseLabel` / `locationLabel` in the form schemas. */
export const PLACE_LABEL_MAX = 160;

/** Rough centre of peninsular Spain, used to bias searches with no better hint. */
export const SPAIN_CENTER: LngLat = { lng: -3.7, lat: 40.2 };

export function isValidLngLat(p: unknown): p is LngLat {
  if (typeof p !== "object" || p === null) return false;
  const { lng, lat } = p as Record<string, unknown>;
  return (
    typeof lng === "number" &&
    typeof lat === "number" &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

function clean(s: string | undefined) {
  const v = s?.trim();
  return v ? v : undefined;
}

/**
 * Turns a Photon feature into a suggestion, or null without usable
 * coordinates or name. "Polideportivo Los Cedros" / "Calle de Ignacio
 * Ellacuría, Madrid"; "Calle de Alcalá, 50" / "Madrid"; "Getafe" /
 * "Comunidad de Madrid". Spanish places skip the country.
 */
export function formatPhotonPlace(feature: PhotonFeature): Place | null {
  const coords = feature.geometry?.coordinates;
  if (!Array.isArray(coords)) return null;
  const point = { lng: coords[0], lat: coords[1] };
  if (!isValidLngLat(point)) return null;

  const p = feature.properties ?? {};
  const street = clean(p.street);
  const streetLine = street && clean(p.housenumber) ? `${street}, ${clean(p.housenumber)}` : street;
  const city = clean(p.city);
  const area = city ? undefined : (clean(p.locality) ?? clean(p.district));
  const title = clean(p.name) ?? streetLine ?? area ?? clean(p.state);
  if (!title) return null;

  const abroad = p.countrycode != null && p.countrycode.toUpperCase() !== "ES";
  const parts = [streetLine, area, city, city ? undefined : clean(p.state), abroad ? clean(p.country) : undefined];
  const seen = new Set([title.toLowerCase()]);
  const subtitleParts: string[] = [];
  for (const part of parts) {
    if (!part || seen.has(part.toLowerCase())) continue;
    seen.add(part.toLowerCase());
    subtitleParts.push(part);
  }
  const subtitle = subtitleParts.join(", ");
  const label = (subtitle ? `${title}, ${subtitle}` : title).slice(0, PLACE_LABEL_MAX).trim();
  const id = p.osm_type && p.osm_id != null ? `${p.osm_type}${p.osm_id}` : `${point.lng},${point.lat}`;
  return { id, title, subtitle, label, ...point };
}

/** Formats a Photon response, dropping unusable features and repeated labels. */
export function formatPhotonResults(body: unknown): Place[] {
  const features = (body as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) return [];
  const places: Place[] = [];
  const labels = new Set<string>();
  for (const feature of features as PhotonFeature[]) {
    const place = formatPhotonPlace(feature);
    if (!place || labels.has(place.label.toLowerCase())) continue;
    labels.add(place.label.toLowerCase());
    places.push(place);
  }
  return places;
}

/** A Nominatim `/search?format=jsonv2&addressdetails=1` result (fields we use). */
type NominatimResult = {
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  address?: Record<string, string | undefined>;
};

/**
 * Formats Nominatim results like Photon's (same titles and labels), so the
 * fallback search looks identical. Nominatim is only used for explicit
 * searches: its usage policy forbids search-as-you-type.
 */
export function formatNominatimResults(body: unknown): Place[] {
  if (!Array.isArray(body)) return [];
  return formatPhotonResults({
    features: (body as NominatimResult[]).map((r): PhotonFeature => {
      const a = r.address ?? {};
      return {
        geometry: { type: "Point", coordinates: [Number(r.lon), Number(r.lat)] },
        properties: {
          osm_type: r.osm_type?.charAt(0).toUpperCase(),
          osm_id: r.osm_id,
          name: r.name || undefined,
          housenumber: a.house_number,
          street: a.road ?? a.pedestrian,
          locality: a.suburb ?? a.neighbourhood ?? a.quarter,
          district: a.city_district,
          city: a.city ?? a.town ?? a.village ?? a.municipality,
          state: a.state ?? a.province,
          country: a.country,
          countrycode: a.country_code?.toUpperCase(),
        },
      };
    }),
  });
}
