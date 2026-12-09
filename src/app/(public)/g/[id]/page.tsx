import { CalendarDays, Lock, MapPin, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { ActionButton } from "@/components/app/action-button";
import { GroupAvatar } from "@/components/app/avatars";
import { LocationMap } from "@/components/app/location-map";
import { MatchCard } from "@/components/app/match-card";
import { EmptyState, SectionTitle } from "@/components/app/page-header";
import { VisibilityIcon } from "@/components/app/visibility-icon";
import { Button } from "@/components/ui/button";
import { formatLevel } from "@/lib/domain/level";
import { FORMAT_LABEL } from "@/lib/domain/matches";
import { getSession } from "@/lib/session";
import { idSchema } from "@/server/action";
import { joinPublicGroup } from "@/server/actions/groups";
import { getMembership } from "@/server/authz";
import { groupById, publicUpcomingMatches } from "@/server/queries";

/** Only public groups exist here; private ones (and bad ids) are a plain 404. */
const publicGroup = cache(async (id: string) => {
  if (!idSchema.safeParse(id).success) return null;
  const group = await groupById(id);
  return group?.visibility === "public" ? group : null;
});

const members = (n: number) => `${n} ${n === 1 ? "miembro" : "miembros"}`;

export async function generateMetadata({ params }: PageProps<"/g/[id]">): Promise<Metadata> {
  const group = await publicGroup((await params).id);
  if (!group) return { title: "Grupo" };
  const description = `${FORMAT_LABEL[group.defaultFormat]} en ${group.baseLabel} · nivel medio ${formatLevel(group.level)} · ${members(group.membersCount)}. Únete en Futgrup.`;
  return { title: group.name, description, openGraph: { title: group.name, description } };
}

/**
 * Public group page (PRD §5.3, phase 3): what a visitor needs to decide to
 * join — base, level, size and upcoming matches — without anyone's name.
 * Members are sent to the full group page.
 */
export default async function PublicGroupPage({ params }: PageProps<"/g/[id]">) {
  const { id } = await params;
  const group = await publicGroup(id);
  if (!group) notFound();
  const session = await getSession();
  const membership = session ? await getMembership(id, session.user.id) : null;
  if (membership?.status === "active") redirect(`/grupos/${id}`);
  const matches = await publicUpcomingMatches(id);
  const here = encodeURIComponent(`/g/${id}`);

  return (
    <>
      <section className="flex flex-col gap-4">
        <div className="flex items-start gap-4">
          <GroupAvatar id={group.id} name={group.name} className="size-14 rounded-2xl text-lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <VisibilityIcon visibility="public" decorative />
              Grupo público · {FORMAT_LABEL[group.defaultFormat]}
            </span>
            <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">{group.name}</h1>
          </div>
        </div>
        {group.description && <p className="text-[15px] leading-normal text-muted-foreground">{group.description}</p>}
        <div className="grid grid-cols-[1fr_auto] items-end gap-3 rounded-2xl border bg-card p-4">
          {group.baseLocation && (
            <LocationMap
              mode="preview"
              point={group.baseLocation}
              label={`Mapa de la base: ${group.baseLabel}`}
              className="col-span-2 h-36"
            />
          )}
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="flex items-start gap-1.5 text-sm">
              <MapPin aria-hidden="true" className="mt-0.5 size-4 flex-none text-muted-foreground" />
              <span className="min-w-0">{group.baseLabel}</span>
            </span>
            <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <UsersRound aria-hidden="true" className="size-4" />
              {members(group.membersCount)}
            </span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-xs text-muted-foreground">Nivel medio</span>
            <span className="font-display text-[44px] leading-none font-bold">{formatLevel(group.level)}</span>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        {!session ? (
          <>
            <Button asChild size="xl" className="halo">
              <Link href={`/registro?next=${here}`}>Únete a Futgrup para jugar</Link>
            </Button>
            <p className="text-center text-[13px] text-muted-foreground">
              ¿Ya tienes cuenta?{" "}
              <Link href={`/entrar?next=${here}`} className="font-semibold text-accent-foreground gamer:text-primary">
                Entra
              </Link>{" "}
              y únete al grupo.
            </p>
          </>
        ) : membership?.status === "banned" ? (
          <p className="flex items-center gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            <Lock aria-hidden="true" className="size-4" /> No puedes unirte a este grupo.
          </p>
        ) : (
          <ActionButton
            size="xl"
            className="halo"
            action={joinPublicGroup.bind(null, id)}
            success={`Ya eres de «${group.name}»`}
            redirectTo={`/grupos/${id}`}
          >
            Unirme al grupo
          </ActionButton>
        )}
      </section>

      <section aria-labelledby="proximos" className="flex flex-col gap-3">
        <SectionTitle id="proximos">Próximos partidos</SectionTitle>
        {matches.length === 0 ? (
          <EmptyState
            icon={<CalendarDays aria-hidden="true" className="size-[22px]" />}
            title="No hay partidos convocados ahora mismo"
            body="Únete al grupo y te enterarás en cuanto convoquen el siguiente."
          />
        ) : (
          <>
            {matches.map((m) => (
              <MatchCard key={m.id} match={m} href={null} />
            ))}
            <p className="text-[13px] text-muted-foreground">Para apuntarte a un partido, primero únete al grupo.</p>
          </>
        )}
      </section>
    </>
  );
}
