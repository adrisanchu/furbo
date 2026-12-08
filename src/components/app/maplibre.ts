"use client";

import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useTheme } from "next-themes";
import { useEffect, useRef, type RefObject } from "react";

/**
 * Shared MapLibre setup for the map canvases (single place, group search).
 * Only imported from modules loaded with `next/dynamic` + `ssr: false`.
 */

// The bundle can't find MapLibre's worker next to itself (it looks it up from
// `import.meta.url`), so emit it as an asset and point MapLibre at it.
maplibregl.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

export { maplibregl };

/** OpenFreeMap vector styles (free, no key; OSM data via OpenMapTiles). */
const STYLE_URL = {
  light: "https://tiles.openfreemap.org/styles/liberty",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

const LOCALE = {
  "AttributionControl.ToggleAttribution": "Mostrar créditos del mapa",
  "NavigationControl.ZoomIn": "Acercar",
  "NavigationControl.ZoomOut": "Alejar",
  "NavigationControl.ResetBearing": "Orientar al norte",
  "Marker.Title": "Ubicación",
  "Map.Title": "Mapa",
  "CooperativeGesturesHandler.WindowsHelpText": "Usa Ctrl + rueda del ratón para hacer zoom",
  "CooperativeGesturesHandler.MacHelpText": "Usa ⌘ + rueda del ratón para hacer zoom",
  "CooperativeGesturesHandler.MobileHelpText": "Usa dos dedos para mover el mapa",
};

/** Neighbourhood level with a point (surrounding streets in view); a whole-Spain view while there's nothing to show. */
export const POINT_ZOOM = 14;
export const EMPTY_ZOOM = 4.5;

/** Light map for the light theme, dark for dark and gamer. */
export function useMapStyleUrl() {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "light" ? STYLE_URL.light : STYLE_URL.dark;
}

/** A map with our defaults: Spanish UI strings, compact attribution, no fade. */
export function createMap(options: Omit<maplibregl.MapOptions, "locale" | "attributionControl">) {
  const map = new maplibregl.Map({ ...options, attributionControl: { compact: true }, locale: LOCALE, fadeDuration: 0 });
  // The compact attribution opens on load and covers small maps; the ⓘ button still shows it.
  map.once("load", () => {
    const attrib = map.getContainer().querySelector(".maplibregl-ctrl-attrib");
    attrib?.classList.remove("maplibregl-compact-show");
    attrib?.removeAttribute("open");
  });
  return map;
}

/** Switches the map style when the theme changes. */
export function useThemedStyle(mapRef: RefObject<maplibregl.Map | null>, styleUrl: string) {
  const applied = useRef(styleUrl);
  useEffect(() => {
    if (!mapRef.current || applied.current === styleUrl) return;
    applied.current = styleUrl;
    mapRef.current.setStyle(styleUrl);
  }, [mapRef, styleUrl]);
}

/** Teardrop pin in the theme's primary colour. `muted` draws it in the foreground colour instead. */
export function pinElement({ muted = false, label }: { muted?: boolean; label?: string } = {}) {
  const el = document.createElement(label ? "button" : "div");
  el.className = "location-pin";
  if (label) {
    (el as HTMLButtonElement).type = "button";
    el.setAttribute("aria-label", label);
    el.style.cursor = "pointer";
    el.style.background = "none";
    el.style.border = "0";
    el.style.padding = "0";
  }
  const fill = muted ? "var(--muted-foreground)" : "var(--primary)";
  const ink = muted ? "var(--background)" : "var(--primary-foreground)";
  el.innerHTML = `<svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true">
    <path d="M17 43c-1-1.5-15-17.5-15-27a15 15 0 0 1 30 0c0 9.5-14 25.5-15 27Z"
      fill="${fill}" stroke="${ink}" stroke-width="2.5"/>
    <circle cx="17" cy="16" r="5.5" fill="${ink}"/>
  </svg>`;
  return el;
}

/** Small dot for the search centre ("you are around here"). */
export function centreElement() {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  el.style.cssText =
    "width:16px;height:16px;border-radius:9999px;background:var(--accent-foreground);border:3px solid var(--background);box-shadow:0 0 0 6px color-mix(in oklab, var(--accent-foreground) 25%, transparent)";
  return el;
}
