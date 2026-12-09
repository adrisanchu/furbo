"use client";

import { useEffect, useRef } from "react";
import type { LngLat } from "@/db/geography";
import { SPAIN_CENTER } from "@/lib/domain/geo";
import type { LocationMapProps } from "./location-map";
import { createMap, EMPTY_ZOOM, maplibregl, pinElement, POINT_ZOOM, useMapStyleUrl, useThemedStyle } from "./maplibre";

export function LocationMapCanvas({ point, center, mode, onPick, label }: Omit<LocationMapProps, "className">) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const onPickRef = useRef(onPick);
  const styleUrl = useMapStyleUrl();
  const picker = mode === "picker";

  useEffect(() => {
    onPickRef.current = onPick;
  });

  // Create the map once per mode; theme and point changes are applied below.
  useEffect(() => {
    const start = point ?? center ?? SPAIN_CENTER;
    const map = createMap({
      container: containerRef.current!,
      style: styleUrl,
      center: [start.lng, start.lat],
      zoom: point || center ? POINT_ZOOM : EMPTY_ZOOM,
      interactive: picker,
      // One finger scrolls the page; two move the map.
      cooperativeGestures: picker,
    });
    mapRef.current = map;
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

  useThemedStyle(mapRef, styleUrl);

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
