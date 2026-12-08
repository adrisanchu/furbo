"use client";

import dynamic from "next/dynamic";
import type { LngLat } from "@/db/geography";
import { cn } from "@/lib/utils";

export type MapGroup = { id: string; name: string; location: LngLat };

export type GroupsMapProps = {
  groups: MapGroup[];
  /** Search centre (the player's area), drawn as a dot. */
  centre: LngLat | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
};

const Canvas = dynamic<GroupsMapProps>(() => import("./groups-map-canvas").then((m) => m.GroupsMapCanvas), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="size-full animate-pulse rounded-2xl border bg-muted" />,
});

/** Public groups on a map (MapLibre + OpenFreeMap, client only). Tap a pin to select its group. */
export function GroupsMap({ className, ...props }: GroupsMapProps & { className?: string }) {
  return (
    <div className={cn("relative h-80", className)}>
      <Canvas {...props} />
    </div>
  );
}
