"use client";

import { useEffect, useRef } from "react";
import { SPAIN_CENTER } from "@/lib/domain/geo";
import type { GroupsMapProps } from "./groups-map";
import { centreElement, createMap, EMPTY_ZOOM, maplibregl, pinElement, useMapStyleUrl, useThemedStyle } from "./maplibre";

/** Closest zoom when fitting the results (one group, or several in the same block). */
const MAX_FIT_ZOOM = 13;

export function GroupsMapCanvas({ groups, centre, selectedId, onSelect }: GroupsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef(new Map<string, maplibregl.Marker>());
  const onSelectRef = useRef(onSelect);
  const styleUrl = useMapStyleUrl();

  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  useEffect(() => {
    const start = centre ?? SPAIN_CENTER;
    const map = createMap({
      container: containerRef.current!,
      style: styleUrl,
      center: [start.lng, start.lat],
      zoom: centre ? 11 : EMPTY_ZOOM,
      // One finger scrolls the page; two move the map.
      cooperativeGestures: true,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    const markers = markersRef.current;
    return () => {
      markers.clear();
      mapRef.current = null;
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- created once; the effects below follow the props
  }, []);

  useThemedStyle(mapRef, styleUrl);

  // One pin per group (rebuilt when the results change) and fit them all in view.
  const key = groups.map((g) => `${g.id}:${g.location.lng},${g.location.lat}`).join("|");
  const centreKey = centre ? `${centre.lng},${centre.lat}` : "";
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = markersRef.current;
    for (const marker of markers.values()) marker.remove();
    markers.clear();

    const added: maplibregl.Marker[] = [];
    if (centre) added.push(new maplibregl.Marker({ element: centreElement() }).setLngLat([centre.lng, centre.lat]).addTo(map));
    for (const g of groups) {
      const el = pinElement({ muted: true, label: g.name });
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectRef.current(g.id);
      });
      const marker = new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([g.location.lng, g.location.lat]).addTo(map);
      markers.set(g.id, marker);
    }

    const points = [...groups.map((g) => g.location), ...(centre ? [centre] : [])];
    if (points.length > 0) {
      const bounds = new maplibregl.LngLatBounds();
      for (const p of points) bounds.extend([p.lng, p.lat]);
      // Extra room on top: pins stand above their point.
      map.fitBounds(bounds, { padding: { top: 64, bottom: 32, left: 40, right: 40 }, maxZoom: MAX_FIT_ZOOM, animate: false });
    }
    return () => {
      for (const m of added) m.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the groups' ids and positions
  }, [key, centreKey]);

  // Highlight the selected group's pin (primary colour, on top).
  useEffect(() => {
    for (const [id, marker] of markersRef.current) {
      const selected = id === selectedId;
      const el = marker.getElement();
      el.replaceChildren(...pinElement({ muted: !selected }).childNodes);
      el.style.zIndex = selected ? "2" : "1";
      el.setAttribute("aria-pressed", String(selected));
    }
  }, [selectedId, key]);

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label="Mapa de grupos públicos"
      className="size-full overflow-hidden rounded-2xl border bg-muted"
    />
  );
}
