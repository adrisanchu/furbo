import { Plus, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { GroupAvatar } from "@/components/app/avatars";
import { EmptyState, SectionTitle } from "@/components/app/page-header";
import { VisibilityIcon } from "@/components/app/visibility-icon";
import { Button } from "@/components/ui/button";
import { discoverySearch, isFullLevelRange, parseDiscoveryParams } from "@/lib/domain/discovery";
import { formatLevel } from "@/lib/domain/level";
import { requireUser } from "@/lib/session";
import { myGroups, publicGroups } from "@/server/queries";
import { DiscoveryFilters } from "./discovery-filters";
import { DiscoveryMap } from "./discovery-map";
import { PublicGroupCard } from "./public-group-card";

export const metadata: Metadata = { title: "Grupos" };

export default async function GroupsPage({ searchParams }: PageProps<"/grupos">) {
  const user = await requireUser();
  const filters = parseDiscoveryParams(await searchParams);
  const [mine, discover] = await Promise.all([myGroups(user.id), publicGroups(user.id, filters)]);
  const toJoin = discover.filter((g) => g.myStatus !== "active");
  const where = filters.near ? ` a menos de ${filters.km} km de ${filters.zone ?? "ti"}` : "";
  const emptyMessage =
    filters.q || filters.near || !isFullLevelRange(filters.level)
      ? `No hay grupos públicos${filters.q ? ` que coincidan con «${filters.q}»` : ""}${where}${
          isFullLevelRange(filters.level) ? "" : ` con nivel ${formatLevel(filters.level[0])}–${formatLevel(filters.level[1])}`
        }.${filters.near && filters.km < 50 ? " Prueba con más distancia." : ""}`
      : "No hay más grupos públicos por ahora.";

  return (
    <>
      <header className="flex items-center justify-between pt-2">
        <h1 className="text-[26px] font-bold tracking-[-0.02em]">Grupos</h1>
        <Button asChild size="lg">
          <Link href="/grupos/nuevo">
            <Plus aria-hidden="true" />
            Crear grupo
          </Link>
        </Button>
      </header>

      <section aria-labelledby="mis-grupos" className="flex flex-col gap-3">
        <SectionTitle id="mis-grupos">Mis grupos</SectionTitle>
        {mine.length === 0 ? (
          <EmptyState
            icon={<UsersRound aria-hidden="true" className="size-[22px]" />}
            title="Todavía no estás en ningún grupo"
            body="Crea el de tus pachangas, únete a uno público o abre el enlace de invitación que te pasen."
          />
        ) : (
          <ul className="flex flex-col gap-2.5">
            {mine.map((g) => (
              <li key={g.id}>
                <Link
                  href={`/grupos/${g.id}`}
                  className="flex items-center gap-3.5 rounded-2xl border bg-card p-3.5 transition-colors hover:border-subtle"
                >
                  <GroupAvatar id={g.id} name={g.name} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[15px] font-semibold">{g.name}</span>
                      <span title={g.visibility === "private" ? "Grupo privado" : "Grupo público"} className="flex">
                        <VisibilityIcon visibility={g.visibility} className="text-muted-foreground" />
                      </span>
                      {g.role === "admin" && (
                        <span className="flex-none rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                          Admin
                        </span>
                      )}
                    </span>
                    <span className="truncate text-[13px] text-muted-foreground">
                      {g.membersCount} {g.membersCount === 1 ? "miembro" : "miembros"} · {g.baseLabel}
                    </span>
                  </span>
                  <span className="flex flex-col items-end">
                    <span className="font-display text-2xl leading-none font-bold">{formatLevel(g.level)}</span>
                    <span className="text-[11px] text-muted-foreground">nivel</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="descubrir" className="flex flex-col gap-3">
        <SectionTitle id="descubrir">Grupos públicos</SectionTitle>
        {/* Keyed on the URL so local filter state resets on back/forward. */}
        <DiscoveryFilters key={discoverySearch(filters)} filters={filters} count={toJoin.length} />
        {toJoin.length === 0 ? (
          <p className="rounded-2xl border border-dashed bg-card p-[18px] text-sm text-muted-foreground">
            {emptyMessage}
          </p>
        ) : filters.view === "mapa" ? (
          <DiscoveryMap groups={toJoin} centre={filters.near} />
        ) : (
          <ul className="flex flex-col gap-2.5">
            {toJoin.map((g) => (
              <li key={g.id}>
                <PublicGroupCard group={g} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
