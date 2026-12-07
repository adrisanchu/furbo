"use client";

import dynamic from "next/dynamic";
import type { LngLat } from "@/db/geography";
import { cn } from "@/lib/utils";

export type LocationMapProps = {
  /** Where the pin is; null shows no pin (picker: tap to place it). */
  point: LngLat | null;
  /** Initial view when there's no point yet (e.g. the group base). */
  center?: LngLat | null;
  /** `preview`: static map with the pin. `picker`: tap or drag the pin. */
  mode: "preview" | "picker";
  onPick?: (point: LngLat) => void;
  /** Accessible name, e.g. the place's label. */
  label: string;
  className?: string;
};

const Canvas = dynamic<Omit<LocationMapProps, "className">>(
  () => import("./location-map-canvas").then((m) => m.LocationMapCanvas),
  {
    ssr: false,
    loading: () => <div aria-hidden="true" className="size-full animate-pulse rounded-xl border bg-muted" />,
  },
);

/**
 * MapLibre + OpenFreeMap, loaded on the client only when a map is shown
 * (WebGL, and keeps maplibre-gl out of every other page). Size it with
 * `className` (default 160px tall).
 */
export function LocationMap({ className, ...props }: LocationMapProps) {
  return (
    <div className={cn("relative h-40", className)}>
      <Canvas {...props} />
    </div>
  );
}
