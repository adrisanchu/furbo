import Link from "next/link";
import { FORMAT_LABEL, type MatchFormat, type MatchStatus } from "@/lib/domain/matches";
import type { Scorer, Team } from "@/lib/domain/scoreboard";
import { formatShortDate } from "@/lib/domain/time";
import { cn } from "@/lib/utils";
import { Scorers } from "./scorers";

export type PastMatchData = {
  id: string;
  groupName: string;
  startsAt: Date;
  format: MatchFormat;
  status: MatchStatus;
  scoreA: number | null;
  scoreB: number | null;
};

/**
 * One row of a past-matches list: date, score and, for played matches, who
 * scored (issue #4). Cancelled matches and matches without an acta get a pill.
 * Render inside a `<ul>`.
 */
export function PlayedMatchRow({
  match,
  scorers,
  showGroup = false,
}: {
  match: PastMatchData;
  scorers?: Record<Team, Scorer[]>;
  /** Show the group name instead of the format (lists that mix groups). */
  showGroup?: boolean;
}) {
  const played = match.status === "played" && match.scoreA != null && match.scoreB != null;
  return (
    <li>
      <Link href={`/partidos/${match.id}`} className="flex flex-col gap-2 px-4 py-3">
        <span className="flex items-center gap-3">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-medium">{formatShortDate(match.startsAt)}</span>
            <span className="truncate text-[13px] text-muted-foreground">
              {showGroup ? match.groupName : FORMAT_LABEL[match.format]}
            </span>
          </span>
          {played ? (
            <span className="font-display text-2xl font-bold tabular-nums">
              <span className="sr-only">Equipo A </span>
              {match.scoreA}–{match.scoreB}
              <span className="sr-only"> Equipo B</span>
            </span>
          ) : (
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold",
                match.status === "cancelled" ? "bg-destructive/15 text-destructive" : "bg-warning/15 text-warning",
              )}
            >
              {match.status === "cancelled" ? "Cancelado" : "Sin acta"}
            </span>
          )}
        </span>
        {played && scorers && <Scorers sides={scorers} variant="compact" />}
      </Link>
    </li>
  );
}
