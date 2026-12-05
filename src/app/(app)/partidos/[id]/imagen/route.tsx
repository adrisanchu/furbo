import { ImageResponse } from "next/og";
import { FORMAT_LABEL } from "@/lib/domain/matches";
import { formatScorer, type Scorer } from "@/lib/domain/scoreboard";
import { formatShortDate } from "@/lib/domain/time";
import { getSession } from "@/lib/session";
import { idSchema } from "@/server/action";
import { getMembership } from "@/server/authz";
import { matchById, scorersForMatches } from "@/server/queries";

/** Dark theme tokens (globals.css); satori can't read CSS variables. */
const C = {
  background: "#0b0d10",
  card: "#14171c",
  border: "#252a32",
  foreground: "#f1f0ea",
  muted: "#9aa3ae",
  primary: "#2be36b",
  warning: "#ffb547",
};

const SIZE = 1080;

function ScorerList({ scorers, align }: { scorers: Scorer[]; align: "left" | "right" }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 10, alignItems: align === "left" ? "flex-start" : "flex-end" }}>
      {scorers.map((s) => (
        <div
          key={`${s.userId}-${s.ownGoal}`}
          style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 34, color: s.ownGoal ? C.muted : C.foreground }}
        >
          {formatScorer(s)}
          {/* Golazo marker (no star glyph in the bundled font). */}
          {s.superGoals > 0 && <div style={{ display: "flex", width: 14, height: 14, borderRadius: 999, background: C.warning }} />}
        </div>
      ))}
    </div>
  );
}

/**
 * Shareable result image (issue #4). Members only: a "Compartir resultado"
 * button fetches it and shares the PNG as a file, so nothing about the match
 * is exposed on a public URL.
 */
export async function GET(_req: Request, ctx: RouteContext<"/partidos/[id]/imagen">) {
  const notFound = () => new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  if (!idSchema.safeParse(id).success) return notFound();
  const session = await getSession();
  if (!session) return notFound();
  const match = await matchById(id);
  if (!match || match.status !== "played" || match.scoreA == null || match.scoreB == null) return notFound();
  const membership = await getMembership(match.groupId, session.user.id);
  if (membership?.status !== "active") return notFound();

  const scorers = (await scorersForMatches([id])).get(id) ?? { A: [], B: [] };
  const winner = match.scoreA > match.scoreB ? "A" : match.scoreB > match.scoreA ? "B" : null;
  const scoreColor = (t: "A" | "B") => (winner && winner !== t ? C.muted : C.foreground);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          padding: 72,
          background: C.background,
          color: C.foreground,
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: 36, color: C.primary, letterSpacing: 2 }}>FUTGRUP</div>
          <div
            style={{
              display: "flex",
              fontSize: 26,
              padding: "8px 20px",
              borderRadius: 999,
              background: C.card,
              border: `2px solid ${C.border}`,
            }}
          >
            Finalizado
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 56, gap: 8 }}>
          <div style={{ display: "flex", fontSize: 44 }}>{match.groupName}</div>
          <div style={{ display: "flex", fontSize: 30, color: C.muted }}>
            {formatShortDate(match.startsAt)} · {FORMAT_LABEL[match.format]}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: 56,
            padding: 56,
            gap: 40,
            flex: 1,
            borderRadius: 48,
            background: C.card,
            border: `2px solid ${C.border}`,
            boxShadow: `0 0 80px rgba(43, 227, 107, 0.18)`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 48 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ display: "flex", fontSize: 32, color: C.muted }}>Equipo A</div>
              <div style={{ display: "flex", fontSize: 200, lineHeight: 1, color: scoreColor("A") }}>{match.scoreA}</div>
            </div>
            <div style={{ display: "flex", fontSize: 96, color: C.muted }}>–</div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ display: "flex", fontSize: 32, color: C.muted }}>Equipo B</div>
              <div style={{ display: "flex", fontSize: 200, lineHeight: 1, color: scoreColor("B") }}>{match.scoreB}</div>
            </div>
          </div>
          {(scorers.A.length > 0 || scorers.B.length > 0) && (
            <div style={{ display: "flex", gap: 32, paddingTop: 36, borderTop: `2px solid ${C.border}` }}>
              <ScorerList scorers={scorers.A.slice(0, 6)} align="left" />
              <ScorerList scorers={scorers.B.slice(0, 6)} align="right" />
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "center", marginTop: 40, fontSize: 26, color: C.muted }}>futgrup.com</div>
      </div>
    ),
    { width: SIZE, height: SIZE, headers: { "Cache-Control": "private, no-store" } },
  );
}
