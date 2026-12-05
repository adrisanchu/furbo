import { Sparkles } from "lucide-react";
import { formatScorer, type Scorer, type Team } from "@/lib/domain/scoreboard";
import { cn } from "@/lib/utils";

function ScorerName({ scorer }: { scorer: Scorer }) {
  return (
    <span className={cn(scorer.ownGoal && "text-muted-foreground")}>
      {formatScorer(scorer)}
      {scorer.superGoals > 0 && (
        <Sparkles
          role="img"
          aria-label={scorer.superGoals > 1 ? `${scorer.superGoals} golazos` : "Golazo"}
          className="ml-0.5 inline size-3 -translate-y-px text-warning"
        />
      )}
    </span>
  );
}

/**
 * Who scored for each side (issue #4), from `scorersByTeam`: one scorer per
 * line under each team. `compact` drops the divider for list rows.
 */
export function Scorers({ sides, variant = "full" }: { sides: Record<Team, Scorer[]>; variant?: "full" | "compact" }) {
  if (sides.A.length === 0 && sides.B.length === 0) return null;

  return (
    <div
      className={cn(
        "grid grid-cols-[1fr_auto_1fr] items-start gap-3 text-[13px]",
        variant === "full" && "border-t pt-3",
      )}
    >
      {(["A", "B"] as const).map((t) => (
        <ul
          key={t}
          aria-label={`Goles del equipo ${t}`}
          className={cn("flex min-w-0 flex-col gap-0.5", t === "A" ? "col-start-1 text-left" : "col-start-3 text-right")}
        >
          {sides[t].map((s) => (
            <li key={`${s.userId}-${s.ownGoal}`} className="break-words">
              <ScorerName scorer={s} />
            </li>
          ))}
        </ul>
      ))}
      <span aria-hidden="true" className="col-start-2 row-start-1 text-sm leading-5">
        ⚽
      </span>
    </div>
  );
}
