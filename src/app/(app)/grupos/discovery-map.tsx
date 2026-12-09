"use client";

import { useState } from "react";
import { GroupsMap } from "@/components/app/groups-map";
import type { LngLat } from "@/db/geography";
import { PublicGroupCard, type PublicGroup } from "./public-group-card";

/** Map view of the search: pins for the results, the tapped group's card below. */
export function DiscoveryMap({ groups, centre }: { groups: PublicGroup[]; centre: LngLat | null }) {
  const located = groups.filter((g): g is PublicGroup & { baseLocation: LngLat } => g.baseLocation != null);
  const [selectedId, setSelectedId] = useState<string | null>(located[0]?.id ?? null);
  const selected = located.find((g) => g.id === selectedId) ?? located[0];
  const hidden = groups.length - located.length;

  return (
    <div className="flex flex-col gap-3">
      <GroupsMap
        groups={located.map((g) => ({ id: g.id, name: g.name, location: g.baseLocation }))}
        centre={centre}
        selectedId={selected?.id ?? null}
        onSelect={setSelectedId}
      />
      {selected && <PublicGroupCard group={selected} />}
      {hidden > 0 && (
        <p className="text-[13px] text-muted-foreground">
          {hidden === 1 ? "1 grupo no tiene" : `${hidden} grupos no tienen`} la base en el mapa; los verás en la lista.
        </p>
      )}
    </div>
  );
}
