"use client";

import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { formatLevel, toDisplayLevel } from "@/lib/domain/level";
import type { SkillBreakdown } from "@/lib/domain/skills";
import { cn } from "@/lib/utils";

const chartConfig = { value: { label: "Valor", color: "var(--primary)" } } satisfies ChartConfig;

/** Colour bands on the 10–100 level scale. */
function band(display: number | null) {
  if (display == null) return "text-subtle";
  if (display >= 80) return "text-accent-foreground gamer:text-primary";
  if (display >= 60) return "text-foreground";
  return "text-muted-foreground";
}

type Datum = { abbr: string; value: number; display: number | null };

/** Axis label: abbreviation over the value, pushed outwards from the centre. */
function SkillTick({
  x,
  y,
  cx,
  cy,
  payload,
  data,
}: {
  x?: number | string;
  y?: number | string;
  cx?: number;
  cy?: number;
  payload?: { value: string; index: number };
  data: Datum[];
}) {
  const px = Number(x ?? 0);
  const py = Number(y ?? 0);
  const dx = px - (cx ?? 0);
  const dy = py - (cy ?? 0);
  const len = Math.hypot(dx, dy) || 1;
  const lx = px + (dx / len) * 14;
  const ly = py + (dy / len) * 14;
  const anchor = Math.abs(dx) < 4 ? "middle" : dx > 0 ? "start" : "end";
  const d = data[payload?.index ?? 0];
  return (
    <g transform={`translate(${lx},${ly})`}>
      <text textAnchor={anchor} y={-6} className="fill-muted-foreground text-[10px] font-semibold tracking-[0.08em]">
        {payload?.value}
      </text>
      <text
        textAnchor={anchor}
        y={14}
        className={cn("fill-current font-display text-[20px] font-bold tabular-nums", band(d?.display ?? null))}
      >
        {d?.display ?? "–"}
      </text>
    </g>
  );
}

/**
 * Skills radar: the level broken down into the six PES axes (`playerSkills`),
 * so MEDIA is exactly the level shown everywhere else. Teammates reshape it
 * with their votes after each match. Plain readout chips under the chart
 * carry the numbers for screen readers.
 */
export function SkillsRadar({ profile, self = false }: { profile: SkillBreakdown | null; self?: boolean }) {
  if (!profile) {
    return (
      <p className="rounded-2xl border border-dashed bg-card p-4 text-sm text-muted-foreground">
        {self
          ? "Tu perfil de juego aparecerá cuando tengas nivel."
          : "Su perfil de juego aparecerá cuando tenga nivel."}
      </p>
    );
  }

  const data: Datum[] = profile.axes.map((a) => ({ abbr: a.abbr, value: a.display, display: a.display }));

  return (
    <div className="relative flex flex-col gap-4 overflow-hidden rounded-3xl border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">MEDIA</span>
          <span
            className={cn(
              "font-display text-[44px] leading-none font-bold tabular-nums",
              band(toDisplayLevel(profile.level)),
            )}
          >
            {formatLevel(profile.level)}
          </span>
        </div>
        {profile.estimated && (
          <span
            title={
              self
                ? "La forma sale de tu autoevaluación hasta que tus compañeros voten tus habilidades."
                : "La forma sale de su autoevaluación hasta que sus compañeros voten sus habilidades."
            }
            className="rounded-full bg-warning/15 px-2.5 py-1 text-[11px] font-bold text-warning"
          >
            Estimación inicial
          </span>
        )}
      </div>

      <ChartContainer
        config={chartConfig}
        aria-hidden="true"
        className={cn(
          "mx-auto -mt-6 aspect-square w-full max-w-[320px]",
          "[&_.recharts-polar-grid-concentric-polygon]:stroke-border [&_.recharts-polar-grid-angle_line]:stroke-border",
          "[&_.recharts-radar-polygon]:drop-shadow-[0_0_10px_rgb(var(--glow-color)/0.45)]",
          "gamer:[&_.recharts-radar-polygon]:drop-shadow-[0_0_18px_rgb(var(--glow-color)/0.7)]",
        )}
      >
        <RadarChart data={data} outerRadius="64%" margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <defs>
            <radialGradient id="skills-fill">
              <stop offset="0%" stopColor="var(--color-value)" stopOpacity={0.15} />
              <stop offset="100%" stopColor="var(--color-value)" stopOpacity={0.45} />
            </radialGradient>
          </defs>
          <PolarGrid gridType="polygon" />
          <PolarRadiusAxis domain={[0, 100]} tickCount={6} tick={false} axisLine={false} />
          <PolarAngleAxis dataKey="abbr" tick={(props) => <SkillTick {...props} data={data} />} />
          <Radar
            dataKey="value"
            fill="url(#skills-fill)"
            stroke="var(--color-value)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            dot={{ r: 3.5, fill: "var(--color-value)", strokeWidth: 0 }}
          />
        </RadarChart>
      </ChartContainer>

      <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {profile.axes.map((a) => (
          <li key={a.skill} className="flex flex-col gap-1">
            <span className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className="truncate text-muted-foreground">{a.label}</span>
              <span className={cn("font-display text-base font-bold tabular-nums", band(a.display))}>
                {a.display}
              </span>
            </span>
            <span aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${a.display}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        La media es {self ? "tu" : "su"} nivel.{" "}
        {profile.estimated
          ? "Por ahora, el reparto entre habilidades sale de la autoevaluación; los votos de los compañeros lo irán ajustando."
          : "Los votos de los compañeros reparten los puntos entre habilidades: si una sube, otra baja."}
      </p>
    </div>
  );
}
