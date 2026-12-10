import { absoluteUrl } from "@/lib/app-url";
import { buildIcs, matchCalendarEvent } from "@/lib/domain/calendar";
import { FORMAT_LABEL } from "@/lib/domain/matches";
import { utcToZonedLocal } from "@/lib/domain/time";
import { getSession } from "@/lib/session";
import { idSchema } from "@/server/action";
import { getMembership } from "@/server/authz";
import { matchById } from "@/server/queries";

/** The match as an .ics event (Apple Calendar, Outlook…), for members of its group. */
export async function GET(_req: Request, ctx: RouteContext<"/partidos/[id]/calendario">) {
  const notFound = () => new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  if (!idSchema.safeParse(id).success) return notFound();
  const session = await getSession();
  if (!session) return notFound();
  const match = await matchById(id);
  if (!match || match.status === "cancelled") return notFound();
  const membership = await getMembership(match.groupId, session.user.id);
  if (membership?.status !== "active") return notFound();

  const event = matchCalendarEvent(
    { ...match, formatLabel: FORMAT_LABEL[match.format] },
    absoluteUrl(`/partidos/${id}`),
  );
  const day = utcToZonedLocal(match.startsAt).slice(0, 10);
  return new Response(buildIcs(event), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="futgrup-${day}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
