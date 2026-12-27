import type { LngLat } from "@/db/geography";
import { isValidLngLat } from "./geo";
import { MAX_RATING as LEVEL_MAX, MIN_RATING as LEVEL_MIN } from "./level";

/**
 * Public group search (PRD §5.3): by distance to a point the browser picks
 * (the player's location or a chosen area, never stored) and by level range.
 * Filters live in the URL so the back button and shared links keep them.
 */

export const RADIUS_KM = [5, 10, 25, 50] as const;
export type RadiusKm = (typeof RADIUS_KM)[number];
export const DEFAULT_RADIUS_KM: RadiusKm = 25;

export type DiscoveryView = "lista" | "mapa";

/** List order. `distancia` only exists with a search centre. */
export const DISCOVERY_SORTS = ["distancia", "miembros", "nivel-desc", "nivel-asc", "nombre"] as const;
export type DiscoverySort = (typeof DISCOVERY_SORTS)[number];

export const SORT_LABEL: Record<DiscoverySort, string> = {
  distancia: "Más cerca",
  miembros: "Más miembros",
  "nivel-desc": "Nivel: de más a menos",
  "nivel-asc": "Nivel: de menos a más",
  nombre: "Nombre (A–Z)",
};

/** Nearest first when searching around a point; most popular first otherwise. */
export function defaultSort(near: LngLat | null): DiscoverySort {
  return near ? "distancia" : "miembros";
}

/** Sorts that make sense for the current search (no distance without a centre). */
export function availableSorts(near: LngLat | null): DiscoverySort[] {
  return DISCOVERY_SORTS.filter((s) => s !== "distancia" || near);
}

export type DiscoveryFilters = {
  q: string;
  /** Search centre, rounded to ~1 km; null = no distance search. */
  near: LngLat | null;
  /** Name of the chosen area ("Getafe"); null = the player's own location. */
  zone: string | null;
  km: RadiusKm;
  /** Level range on the stored 1–10 scale (shown ×10); the full range means no level filter. */
  level: [number, number];
  sort: DiscoverySort;
  view: DiscoveryView;
};

/**
 * Two decimals ≈ 1.1 km: precise enough to sort nearby pitches, vague enough
 * that the URL (and our server logs) never hold someone's exact location.
 */
export function roundCoord(n: number) {
  return Math.round(n * 100) / 100;
}

export function roundPoint(p: LngLat): LngLat {
  return { lng: roundCoord(p.lng), lat: roundCoord(p.lat) };
}

type Params = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function parseLevel(raw: string | undefined): [number, number] {
  const m = raw?.match(/^(\d{1,2})-(\d{1,2})$/);
  if (!m) return [LEVEL_MIN, LEVEL_MAX];
  const clamp = (n: number) => Math.min(LEVEL_MAX, Math.max(LEVEL_MIN, n));
  const a = clamp(Number(m[1]));
  const b = clamp(Number(m[2]));
  return a <= b ? [a, b] : [b, a];
}

/** Reads the filters from the page's search params, ignoring anything invalid. */
export function parseDiscoveryParams(params: Params): DiscoveryFilters {
  const q = (one(params.q) ?? "").trim().slice(0, 80);
  const point = { lng: Number(one(params.lng)), lat: Number(one(params.lat)) };
  const near = one(params.lng) && one(params.lat) && isValidLngLat(point) ? roundPoint(point) : null;
  const kmRaw = Number(one(params.km));
  const km = (RADIUS_KM as readonly number[]).includes(kmRaw) ? (kmRaw as RadiusKm) : DEFAULT_RADIUS_KM;
  const zone = near ? (one(params.zona) ?? "").trim().slice(0, 80) || null : null;
  const sortRaw = one(params.orden);
  const sort = availableSorts(near).find((s) => s === sortRaw) ?? defaultSort(near);
  return {
    q,
    near,
    zone,
    km,
    level: parseLevel(one(params.nivel)),
    sort,
    view: one(params.vista) === "mapa" ? "mapa" : "lista",
  };
}

export function isFullLevelRange([min, max]: [number, number]) {
  return min <= LEVEL_MIN && max >= LEVEL_MAX;
}

/** Back to a query string, leaving defaults out so URLs stay short. */
export function discoverySearch(filters: DiscoveryFilters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.near) {
    const { lng, lat } = roundPoint(filters.near);
    params.set("lat", String(lat));
    params.set("lng", String(lng));
    if (filters.zone) params.set("zona", filters.zone);
    if (filters.km !== DEFAULT_RADIUS_KM) params.set("km", String(filters.km));
  }
  if (!isFullLevelRange(filters.level)) params.set("nivel", `${filters.level[0]}-${filters.level[1]}`);
  if (filters.sort !== defaultSort(filters.near) && availableSorts(filters.near).includes(filters.sort)) {
    params.set("orden", filters.sort);
  }
  if (filters.view === "mapa") params.set("vista", "mapa");
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** "800 m", "3,2 km", "24 km". */
export function formatDistance(meters: number) {
  if (meters < 950) return `${Math.max(100, Math.round(meters / 100) * 100)} m`;
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(1).replace(".", ",")} km` : `${Math.round(km)} km`;
}
