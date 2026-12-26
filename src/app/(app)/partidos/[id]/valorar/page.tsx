import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { fullName } from "@/lib/domain/nickname";
import { areRatingsOpen, ratingsDeadline } from "@/lib/domain/rating-bonus";
import type { Skill } from "@/lib/domain/skills";
import { formatDateTime } from "@/lib/domain/time";
import { requireUser } from "@/lib/session";
import { idSchema } from "@/server/action";
import { getMembership } from "@/server/authz";
import { matchById, matchLineup, matchRatings, mySkillNudges, playerSkills } from "@/server/queries";
import { RatingsForm } from "./ratings-form";

export const metadata: Metadata = { title: "Valorar jugadores" };

export default async function RateMatchPage({ params }: PageProps<"/partidos/[id]/valorar">) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const user = await requireUser();
  const match = await matchById(id);
  if (!match || match.status !== "played") notFound();
  const membership = await getMembership(match.groupId, user.id);
  if (membership?.status !== "active") notFound();

  const [lineup, ratings, nudges] = await Promise.all([
    matchLineup(id),
    matchRatings(id, user.id),
    mySkillNudges(id, user.id),
  ]);
  // Nobody rates themselves (not even their skills).
  const others = lineup.filter((p) => p.userId !== user.id);
  // Current values per skill, so raters nudge from where each player is now.
  const profiles = await playerSkills(others.map((p) => p.userId));
  const open = areRatingsOpen(match, new Date());
  const deadline = match.ratingsClosedAt ?? ratingsDeadline(match.resultRecordedAt ?? match.startsAt);

  return (
    <>
      <PageHeader
        backHref={`/partidos/${id}`}
        title="Valorar jugadores"
        eyebrow={`${match.groupName} · ${formatDateTime(match.startsAt)} · ${match.scoreA}–${match.scoreB}`}
      />
      <p className="-mt-3 text-sm text-muted-foreground">
        {open
          ? `Pon una nota de 0 a 10 a cada uno según cómo jugó, hasta el ${formatDateTime(deadline)}. Solo se ve la media de cada jugador, nunca tu nota. Después, las notas ajustan un poco el nivel. Si quieres, di también qué habilidades le subirías o bajarías: no cambia su nivel, reparte sus puntos entre habilidades.`
          : `Las notas se cerraron el ${formatDateTime(deadline)} y ya cuentan para el nivel. Estas son las que pusiste.`}
      </p>
      <RatingsForm
        matchId={id}
        players={others.map((p) => ({
          userId: p.userId,
          label: fullName(p),
          team: p.team,
          isGoalkeeper: p.isGoalkeeper,
          skills: Object.fromEntries(
            (profiles.get(p.userId)?.axes ?? []).map((a) => [a.skill, a.display]),
          ) as Partial<Record<Skill, number>>,
        }))}
        initial={Object.fromEntries(ratings.mine)}
        initialSkills={nudges}
        readOnly={!open}
      />
    </>
  );
}
