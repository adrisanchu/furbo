import { ImageResponse } from "next/og";
import { idSchema } from "@/server/action";
import { formatLevel } from "@/lib/domain/level";
import { FORMAT_LABEL } from "@/lib/domain/matches";
import { groupById } from "@/server/queries";

/** Dark theme tokens (globals.css); satori can't read CSS variables. */
const C = {
  background: "#0b0d10",
  card: "#14171c",
  border: "#252a32",
  foreground: "#f1f0ea",
  muted: "#9aa3ae",
  primary: "#2be36b",
};

export const alt = "Grupo de fútbol en Futgrup";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Link preview for the public group page (WhatsApp, etc.). Only public
 * groups get their details; anything else gets the plain Futgrup card.
 */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = idSchema.safeParse(id).success ? await groupById(id) : null;
  const group = found?.visibility === "public" ? found : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          background: C.background,
          color: C.foreground,
        }}
      >
        <div style={{ display: "flex", fontSize: 32, color: C.primary, letterSpacing: 2 }}>FUTGRUP</div>
        {group ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", fontSize: 28, color: C.muted }}>
              Grupo público · {FORMAT_LABEL[group.defaultFormat]}
            </div>
            <div style={{ display: "flex", fontSize: 76, fontWeight: 700, lineHeight: 1.05 }}>{group.name}</div>
            <div style={{ display: "flex", fontSize: 32, color: C.muted }}>{group.baseLabel}</div>
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: 64, fontWeight: 700 }}>Organiza tus partidos de fútbol</div>
        )}
        {group ? (
          <div style={{ display: "flex", gap: 24 }}>
            {[
              ["Nivel medio", formatLevel(group.level)],
              ["Miembros", String(group.membersCount)],
            ].map(([label, value]) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  padding: "18px 28px",
                  borderRadius: 20,
                  background: C.card,
                  border: `2px solid ${C.border}`,
                }}
              >
                <div style={{ display: "flex", fontSize: 24, color: C.muted }}>{label}</div>
                <div style={{ display: "flex", fontSize: 56, fontWeight: 700 }}>{value}</div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: 30, color: C.muted }}>Grupos, apuntados y cuentas claras.</div>
        )}
      </div>
    ),
    size,
  );
}
