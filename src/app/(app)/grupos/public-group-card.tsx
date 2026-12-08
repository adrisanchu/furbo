import { Lock, MapPin } from "lucide-react";
import Link from "next/link";
import { ActionButton } from "@/components/app/action-button";
import { GroupAvatar } from "@/components/app/avatars";
import type { LngLat } from "@/db/geography";
import { formatDistance } from "@/lib/domain/discovery";
import { formatLevel } from "@/lib/domain/level";
import { joinPublicGroup } from "@/server/actions/groups";

export type PublicGroup = {
  id: string;
  name: string;
  baseLabel: string;
  baseLocation: LngLat | null;
  membersCount: number;
  level: number;
  /** Metres from the search centre; null without one. */
  distance: number | null;
  myStatus: string | null;
};

/** A public group in the search results (list, or the one picked on the map). */
export function PublicGroupCard({ group }: { group: PublicGroup }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3.5">
      <Link href={`/grupos/${group.id}`} className="flex items-center gap-3.5">
        <GroupAvatar id={group.id} name={group.name} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[15px] font-semibold">{group.name}</span>
          <span className="truncate text-[13px] text-muted-foreground">
            {group.membersCount} {group.membersCount === 1 ? "miembro" : "miembros"} · {group.baseLabel}
          </span>
          {group.distance != null && (
            <span className="flex items-center gap-1 text-[13px] font-semibold text-accent-foreground gamer:text-primary">
              <MapPin aria-hidden="true" className="size-3.5" />a {formatDistance(group.distance)}
            </span>
          )}
        </span>
        <span className="flex flex-col items-end">
          <span className="font-display text-2xl leading-none font-bold">{formatLevel(group.level)}</span>
          <span className="text-[11px] text-muted-foreground">nivel medio</span>
        </span>
      </Link>
      {group.myStatus === "banned" ? (
        <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <Lock aria-hidden="true" className="size-3.5" /> No puedes unirte a este grupo
        </span>
      ) : (
        <ActionButton
          variant="outline"
          size="lg"
          className="border-primary text-accent-foreground gamer:text-primary"
          action={joinPublicGroup.bind(null, group.id)}
          success={`Ya eres de «${group.name}»`}
          redirectTo={`/grupos/${group.id}`}
        >
          Unirme
        </ActionButton>
      )}
    </div>
  );
}
