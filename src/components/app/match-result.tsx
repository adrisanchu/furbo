import { Hand, Star } from "lucide-react";
import { formatLevel, roundRating } from "@/lib/domain/level";
import { statSummary } from "@/lib/domain/match-report";
import { fullName, shortName } from "@/lib/domain/nickname";
import { formatRating } from "@/lib/domain/ratings";
import { scorersByTeam } from "@/lib/domain/scoreboard";
import { formatPlayedDay } from "@/lib/domain/time";
import { cn } from "@/lib/utils";
import { PlayerAvatar } from "./avatars";
import { Scorers } from "./scorers";

type LineupRow = {
  userId: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  nickname: string | null;
  team: "A" | "B";
  isGoalkeeper: boolean;
  goals: number;
  assists: number;
  saves: number;
  ownGoals: number;
  superGoals: number;
  superSaves: number;
  ratingBefore: number | null;
  /** Level change from the result (Elo). */
  delta: number | null;
  /** Level change from the ratings bonus, once ratings closed (phase 2c). */
  ratingBonus?: number | null;
  currentRating: number | null;
};

function formatDelta(delta: number) {
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "±";
  return `${sign}${Math.abs(delta).toFixed(2)}`;
}

/**
 * The "Resultado" block (design sketch): the scoreboard with who scored
 * (issue #4), then both teams with their average level, each player's stats
 * and level change (+0.12 / −0.08). Without a score it shows the planned line-up.
 */
export function MatchResult({
  lineup,
  score,
  playedAt,
  meId,
  ratings,
  mvpId,
}: {
  lineup: LineupRow[];
  score: { A: number; B: number } | null;
  /** Kick-off, for the "Finalizado · Hoy" line. */
  playedAt: Date;
  meId: string;
  /** Average rating received per player (phase 2b). */
  ratings?: Map<string, { average: number; count: number }>;
  mvpId?: string | null;
}) {
  const team = (t: "A" | "B") => lineup.filter((p) => p.team === t);
  // Average level the teams had going into the match (current level for a plan).
  const average = (rows: LineupRow[]) => {
    const values = rows.map((r) => r.ratingBefore ?? r.currentRating).filter((v): v is number => v != null);
    return values.length ? roundRating(values.reduce((a, b) => a + b, 0) / values.length) : null;
  };
  const winner = score ? (score.A > score.B ? "A" : score.B > score.A ? "B" : null) : null;
  const scorers = scorersByTeam(lineup.map((p) => ({ ...p, name: shortName(p) })));

  return (
    <section aria-labelledby="resultado" className="flex flex-col gap-3">
      <h2 id="resultado" className="text-lg font-bold">
        {score ? "Resultado" : "Equipos previstos"}
      </h2>
      {score && (
        <div className="flex flex-col gap-3 rounded-3xl border bg-card p-5 halo">
          <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <span className="rounded-full bg-muted px-2 py-0.5 text-foreground">Finalizado</span>
            {formatPlayedDay(playedAt)}
          </p>
          <div className="flex items-center justify-center gap-5">
            <span className="flex flex-col items-center">
              <span className="text-[13px] font-semibold text-muted-foreground">Equipo A</span>
              <span className={cn("font-display text-[72px] leading-[0.9] font-bold", winner === "B" && "text-muted-foreground")}>
                {score.A}
              </span>
            </span>
            <span aria-hidden="true" className="font-display text-4xl text-subtle">
              –
            </span>
            <span className="flex flex-col items-center">
              <span className="text-[13px] font-semibold text-muted-foreground">Equipo B</span>
              <span className={cn("font-display text-[72px] leading-[0.9] font-bold", winner === "A" && "text-muted-foreground")}>
                {score.B}
              </span>
            </span>
            <span className="sr-only">{winner ? `Gana el equipo ${winner}` : "Empate"}</span>
          </div>
          <Scorers sides={scorers} />
        </div>
      )}
      <div className="flex flex-col gap-3">
        {(["A", "B"] as const).map((t) => {
          const rows = team(t);
          const avg = average(rows);
          return (
            <div key={t} className="flex flex-col gap-2 rounded-2xl border bg-card p-3.5">
              <div className="flex items-baseline justify-between">
                <h3 className="text-[15px] font-bold">Equipo {t}</h3>
                {avg != null && <span className="text-[13px] text-muted-foreground">nivel medio {formatLevel(avg)}</span>}
              </div>
              {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin jugadores</p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {rows.map((p) => {
                    const summary = statSummary(p);
                    const total = p.delta == null ? null : Math.round((p.delta + (p.ratingBonus ?? 0)) * 100) / 100;
                    return (
                      <li key={p.userId} className="flex items-center gap-2.5">
                        <PlayerAvatar id={p.userId} name={fullName(p)} highlight={p.userId === meId} className="size-8" />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="flex items-center gap-1 truncate text-sm font-medium">
                            {p.userId === meId ? "Tú" : shortName(p)}
                            {p.isGoalkeeper && <Hand aria-label="Portero" className="size-3.5 flex-none text-muted-foreground" />}
                            {p.userId === mvpId && (
                              <span className="flex flex-none items-center gap-0.5 rounded-full bg-warning/15 px-1.5 py-0.5 text-[10px] font-bold text-warning">
                                <Star aria-hidden="true" className="size-3 fill-current" />
                                MVP
                              </span>
                            )}
                          </span>
                          {summary && <span className="truncate text-xs text-muted-foreground">{summary}</span>}
                          {p.ratingBonus != null && p.ratingBonus !== 0 && (
                            <span className="text-xs text-muted-foreground">
                              Notas{" "}
                              <span className={p.ratingBonus > 0 ? "text-level-up" : "text-level-down"}>
                                {formatDelta(p.ratingBonus)}
                              </span>
                            </span>
                          )}
                        </span>
                        {ratings?.get(p.userId) && (
                          <span
                            title={`${ratings.get(p.userId)!.count} valoraciones`}
                            className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-bold tabular-nums"
                          >
                            <span className="sr-only">Nota media </span>
                            {formatRating(Math.round(ratings.get(p.userId)!.average * 10) / 10)}
                          </span>
                        )}
                        {total != null && (
                          <span
                            title={p.ratingBonus ? "Resultado + notas" : "Resultado"}
                            className={cn(
                              "font-display text-base font-bold tabular-nums",
                              total > 0 && "text-level-up",
                              total < 0 && "text-level-down",
                              total === 0 && "text-muted-foreground",
                            )}
                          >
                            <span className="sr-only">Cambio de nivel </span>
                            {formatDelta(total)}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
