import "server-only";
import { absoluteUrl } from "@/lib/app-url";
import { actionEmail, sendEmail } from "@/lib/email";

/**
 * Emails to the app owner (PRD §10 fase 4): a new player signed up, a new
 * group was created. Recipients come from ADMIN_NOTIFY_EMAIL (comma-separated)
 * so no address lives in the code; unset means no alerts. Never throws.
 */

function recipients() {
  return (process.env.ADMIN_NOTIFY_EMAIL ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const FOOTER = "Aviso para la administración de Futgrup (ADMIN_NOTIFY_EMAIL).";

async function alertOwner(subject: string, body: { title: string; intro: string; cta?: string; url?: string }) {
  const to = recipients();
  if (!to.length) return;
  const results = await Promise.allSettled(
    to.map((address) => sendEmail({ to: address, subject, ...actionEmail({ ...body, footer: FOOTER }) })),
  );
  for (const r of results) if (r.status === "rejected") console.error("[owner-alert]", r.reason);
}

export async function alertNewUser(user: {
  email: string;
  name?: string | null;
  nickname?: string | null;
  /** How they signed up, from the Better Auth endpoint. */
  method: "password" | "magic-link" | "other";
}) {
  const how = { password: " con contraseña", "magic-link": " con enlace mágico", other: "" }[user.method];
  const intro = user.nickname
    ? `${user.name} (@${user.nickname}, ${user.email}) se ha registrado${how}.`
    : `${user.email} se ha registrado${how}. Completará su nombre y apodo en la bienvenida.`;
  await alertOwner(`Nuevo jugador en Futgrup: ${user.nickname ? user.name : user.email}`, {
    title: "Nuevo jugador",
    intro,
  });
}

export async function alertNewGroup(
  group: { id: string; name: string; visibility: "public" | "private"; baseLabel: string },
  owner: { name: string; nickname: string | null },
) {
  const kind = group.visibility === "public" ? "público" : "privado";
  const by = owner.nickname ? `@${owner.nickname}` : owner.name;
  await alertOwner(`Nuevo grupo en Futgrup: ${group.name} (${kind})`, {
    title: "Nuevo grupo",
    intro: `${by} ha creado «${group.name}», grupo ${kind} con base en ${group.baseLabel}.`,
    // Private groups have no page the owner can open without being a member.
    ...(group.visibility === "public" ? { cta: "Ver el grupo", url: absoluteUrl(`/g/${group.id}`) } : {}),
  });
}
