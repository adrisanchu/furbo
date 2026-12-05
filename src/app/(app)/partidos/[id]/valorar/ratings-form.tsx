"use client";

import { ChevronDown, Hand, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { formatRating, RATING_MAX, RATING_MIN, RATING_STEP } from "@/lib/domain/ratings";
import { SKILL_MAX, SKILLS, type Skill } from "@/lib/domain/skills";
import { cn } from "@/lib/utils";
import type { RateMatchInput } from "@/lib/validation/ratings";
import { rateMatch } from "@/server/actions/ratings";

type Player = { userId: string; label: string; team: "A" | "B"; isGoalkeeper: boolean };
type SkillVotes = Partial<Record<Skill, number | null>>;

const LEVELS = Array.from({ length: SKILL_MAX }, (_, i) => i + 1);

/** One skill: five taps (1–5); tapping the chosen one again clears it. */
function SkillRow({
  label,
  abbr,
  value,
  disabled,
  onChange,
}: {
  label: string;
  abbr: string;
  value: number | null;
  disabled: boolean;
  onChange: (value: number | null) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex w-24 flex-none flex-col leading-tight">
        <span className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground">{abbr}</span>
        <span className="truncate text-[13px]">{label}</span>
      </span>
      <div role="radiogroup" aria-label={label} className="flex flex-1 justify-between">
        {LEVELS.map((n) => {
          const on = value != null && n <= value;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              aria-label={`${n} de ${SKILL_MAX}`}
              disabled={disabled}
              onClick={() => onChange(value === n ? null : n)}
              className="group/dot flex size-10 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default"
            >
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full border text-xs font-bold tabular-nums transition-colors",
                  on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-muted text-subtle",
                  value === n && "halo",
                )}
              >
                {n}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * One 0–10 (half-point) slider per player; untouched players stay "Sin nota".
 * Under each, optional skill votes (1–5) for the skills radar (issue #5).
 */
export function RatingsForm({
  matchId,
  players,
  initial,
  initialSkills,
  readOnly = false,
}: {
  matchId: string;
  players: Player[];
  initial: Record<string, number>;
  initialSkills: Record<string, Partial<Record<Skill, number>>>;
  /** Ratings window closed: show the user's ratings without editing. */
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [scores, setScores] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(players.map((p) => [p.userId, initial[p.userId] ?? null])),
  );
  const [skills, setSkills] = useState<Record<string, SkillVotes>>(() =>
    Object.fromEntries(players.map((p) => [p.userId, { ...initialSkills[p.userId] }])),
  );
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(players.map((p) => [p.userId, Object.keys(initialSkills[p.userId] ?? {}).length > 0])),
  );

  const scoreChanged = (id: string) => (scores[id] ?? null) !== (initial[id] ?? null);
  const changedSkills = (id: string) =>
    SKILLS.map((s) => s.key).filter((k) => (skills[id]?.[k] ?? null) !== (initialSkills[id]?.[k] ?? null));
  const changes: RateMatchInput["ratings"] = players.flatMap((p) => {
    const keys = changedSkills(p.userId);
    if (!scoreChanged(p.userId) && keys.length === 0) return [];
    return [
      {
        userId: p.userId,
        ...(scoreChanged(p.userId) && { score: scores[p.userId] ?? null }),
        ...(keys.length > 0 && { skills: Object.fromEntries(keys.map((k) => [k, skills[p.userId]?.[k] ?? null])) }),
      },
    ];
  });
  const rated = players.filter((p) => scores[p.userId] != null).length;

  function submit() {
    startTransition(async () => {
      const result = await rateMatch(matchId, { ratings: changes });
      if (!result.ok) return void toast.error(result.error);
      toast.success("Valoraciones guardadas");
      router.push(`/partidos/${matchId}`);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {(["A", "B"] as const).map((team) => {
        const roster = players.filter((p) => p.team === team);
        if (!roster.length) return null;
        return (
          <section key={team} aria-labelledby={`equipo-${team}`} className="flex flex-col gap-2">
            <h2 id={`equipo-${team}`} className="text-[13px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
              Equipo {team}
            </h2>
            <ul className="flex flex-col divide-y rounded-2xl border bg-card">
              {roster.map((p) => {
                const score = scores[p.userId] ?? null;
                const inputId = `nota-${p.userId}`;
                const panelId = `habilidades-${p.userId}`;
                const voted = SKILLS.filter((s) => skills[p.userId]?.[s.key] != null).length;
                const expanded = open[p.userId] ?? false;
                return (
                  <li key={p.userId} className="flex flex-col gap-2 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <label htmlFor={inputId} className="flex min-w-0 flex-1 items-center gap-1.5 text-[15px] font-medium">
                        <span className="truncate">{p.label}</span>
                        {p.isGoalkeeper && <Hand aria-label="Portero" className="size-4 flex-none text-muted-foreground" />}
                      </label>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "font-display text-[28px] leading-none font-bold tabular-nums",
                          score == null && "text-sm font-sans font-medium text-subtle",
                        )}
                      >
                        {score == null ? "Sin nota" : formatRating(score)}
                      </span>
                      {score != null && !readOnly && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-lg"
                          aria-label={`Quitar la nota de ${p.label}`}
                          onClick={() => setScores((s) => ({ ...s, [p.userId]: null }))}
                        >
                          <X />
                        </Button>
                      )}
                    </div>
                    <input
                      id={inputId}
                      type="range"
                      min={RATING_MIN}
                      max={RATING_MAX}
                      step={RATING_STEP}
                      value={score ?? 5}
                      disabled={readOnly}
                      aria-valuetext={score == null ? "Sin nota" : formatRating(score)}
                      onChange={(e) => setScores((s) => ({ ...s, [p.userId]: Number(e.target.value) }))}
                      className={cn("h-11 w-full accent-primary", score == null && "opacity-40")}
                    />
                    {(!readOnly || voted > 0) && (
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={panelId}
                        onClick={() => setOpen((o) => ({ ...o, [p.userId]: !expanded }))}
                        className="-mx-1 flex items-center gap-1.5 self-start rounded-lg px-1 py-1 text-[13px] font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", expanded && "rotate-180")} />
                        Habilidades
                        <span className="font-normal">{voted > 0 ? `· ${voted}/${SKILLS.length}` : "(opcional)"}</span>
                      </button>
                    )}
                    {expanded && (
                      <div id={panelId} className="flex flex-col gap-1 rounded-xl bg-muted/50 px-3 py-2">
                        {SKILLS.map((s) => (
                          <SkillRow
                            key={s.key}
                            label={s.label}
                            abbr={s.abbr}
                            value={skills[p.userId]?.[s.key] ?? null}
                            disabled={readOnly}
                            onChange={(v) =>
                              setSkills((all) => ({ ...all, [p.userId]: { ...all[p.userId], [s.key]: v } }))
                            }
                          />
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {!readOnly && (
        <div className="flex flex-col gap-2">
          <Button size="xl" disabled={pending || changes.length === 0} onClick={submit}>
            {pending && <Spinner />}
            Guardar notas
          </Button>
          <p className="text-center text-[13px] text-muted-foreground">
            {rated} de {players.length} valorados. Puedes cambiarlas hasta que se cierren las notas.
          </p>
        </div>
      )}
    </div>
  );
}
