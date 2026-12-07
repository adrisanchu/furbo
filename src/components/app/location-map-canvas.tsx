"use client";

import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import type { LngLat } from "@/db/geography";
import { SPAIN_CENTER } from "@/lib/domain/geo";
import type { LocationMapProps } from "./location-map";

// The bundle can't find MapLibre's worker next to itself (it looks it up from
// `import.meta.url`), so emit it as an asset and point MapLibre at it.
maplibregl.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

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
const POINT_ZOOM = 14;
const EMPTY_ZOOM = 4.5;

function pinElement() {
  const el = document.createElement("div");
  el.className = "location-pin";
  el.innerHTML = `<svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true">
    <path d="M17 43c-1-1.5-15-17.5-15-27a15 15 0 0 1 30 0c0 9.5-14 25.5-15 27Z"
      fill="var(--primary)" stroke="var(--primary-foreground)" stroke-width="2.5"/>
    <circle cx="17" cy="16" r="5.5" fill="var(--primary-foreground)"/>
  </svg>`;
  return el;
}

export function LocationMapCanvas({ point, center, mode, onPick, label }: Omit<LocationMapProps, "className">) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const styleRef = useRef<string | null>(null);
  const onPickRef = useRef(onPick);
  const { resolvedTheme } = useTheme();
  const styleUrl = resolvedTheme === "light" ? STYLE_URL.light : STYLE_URL.dark;
  const picker = mode === "picker";

  useEffect(() => {
    onPickRef.current = onPick;
  });

  // Create the map once per mode; theme and point changes are applied below.
  useEffect(() => {
    const start = point ?? center ?? SPAIN_CENTER;
    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: styleUrl,
      center: [start.lng, start.lat],
      zoom: point || center ? POINT_ZOOM : EMPTY_ZOOM,
      interactive: picker,
      // One finger scrolls the page; two move the map.
      cooperativeGestures: picker,
      attributionControl: { compact: true },
      locale: LOCALE,
      fadeDuration: 0,
    });
    mapRef.current = map;
    styleRef.current = styleUrl;
    // The compact attribution opens on load and covers small maps; the ⓘ button still shows it.
    map.once("load", () => {
      const attrib = map.getContainer().querySelector(".maplibregl-ctrl-attrib");
      attrib?.classList.remove("maplibregl-compact-show");
      attrib?.removeAttribute("open");
    });
    if (picker) {
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      map.on("click", (e) => {
        const next = { lng: e.lngLat.lng, lat: e.lngLat.lat };
        setMarker(next);
        onPickRef.current?.(next);
      });
    }
    return () => {
      markerRef.current = null;
      mapRef.current = null;
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recreated only when the mode changes
  }, [picker]);

  useEffect(() => {
    if (!mapRef.current || styleRef.current === styleUrl) return;
    styleRef.current = styleUrl;
    mapRef.current.setStyle(styleUrl);
  }, [styleUrl]);

  function setMarker(at: LngLat) {
    const map = mapRef.current;
    if (!map) return;
    if (markerRef.current) {
      markerRef.current.setLngLat([at.lng, at.lat]);
      return;
    }
    const marker = new maplibregl.Marker({ element: pinElement(), anchor: "bottom", draggable: picker })
      .setLngLat([at.lng, at.lat])
      .addTo(map);
    marker.on("dragend", () => {
      const { lng, lat } = marker.getLngLat();
      onPickRef.current?.({ lng, lat });
    });
    markerRef.current = marker;
  }

  // Follow the point set from outside (initial value, a picked suggestion).
  const lng = point?.lng;
  const lat = point?.lat;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lng == null || lat == null) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    setMarker({ lng, lat });
    if (!map.getBounds().contains([lng, lat]) || map.getZoom() < 12) {
      map.jumpTo({ center: [lng, lat], zoom: POINT_ZOOM });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setMarker only reads refs
  }, [lng, lat, picker]);

  return (
    <div
      ref={containerRef}
      role={picker ? "group" : "img"}
      aria-label={label}
      className="size-full overflow-hidden rounded-xl border bg-muted"
    />
  );
}
