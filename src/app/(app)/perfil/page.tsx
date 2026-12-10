import { RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { initials } from "@/components/app/avatars";
import { LevelChart } from "@/components/app/level-chart";
import { LevelIndicator } from "@/components/app/level-indicator";
import { SkillsRadar } from "@/components/app/skills-radar";
import { formatShortDate } from "@/lib/domain/time";
import { formatRating } from "@/lib/domain/ratings";
import { cn } from "@/lib/utils";
import { canChangeNickname, nextNicknameChangeAt } from "@/lib/domain/nickname";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/session";
import { POSITION_LABEL, type Position } from "@/lib/validation/profile";
import { pushDeviceCount } from "@/server/push";
import { hasPassword, levelHistory, myGroups, notificationPrefsOf, playerSkills, playerTotals } from "@/server/queries";
import { NotificationSettings } from "./notification-settings";
import { PasswordForm } from "./password-form";
import { ProfileForm } from "./profile-form";
import { SignOutButton } from "./sign-out-button";
import { ThemePicker } from "./theme-picker";

export const metadata: Metadata = { title: "Perfil" };

const dayFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });
const monthFmt = new Intl.DateTimeFormat("es-ES", { month: "short", year: "numeric", timeZone: "Europe/Madrid" });

export default async function ProfilePage() {
  const user = await requireUser();
  const [groups, history, [totals], withPassword, skills, notificationPrefs, devices] = await Promise.all([
    myGroups(user.id),
    levelHistory(user.id),
    playerTotals({ userId: user.id }),
    hasPassword(user.id),
    playerSkills([user.id]),
    notificationPrefsOf(user.id),
    pushDeviceCount(user.id),
  ]);
  // One entry per match: the result row plus, once ratings closed, the bonus row.
  const timeline = history.reduce<
    ((typeof history)[number] & { bonus: number | null })[]
  >((acc, h) => {
    const last = acc[acc.length - 1];
    if (h.matchId && last?.matchId === h.matchId) {
      last.delta = Math.round((last.delta + h.delta) * 100) / 100;
      last.ratingAfter = h.ratingAfter;
      if (h.source === "ratings") last.bonus = h.delta;
      return acc;
    }
    acc.push({ ...h, bonus: h.source === "ratings" ? h.delta : null });
    return acc;
  }, []);
  const recent = timeline.filter((h) => h.matchId).slice(-5).reverse();
  const position = (user.preferredPosition ?? "any") as Position;
  const matchesPlayed = user.matchesPlayed ?? 0;
  const changedAt = user.nicknameChangedAt ? new Date(user.nicknameChangedAt) : null;
  const nextChange = nextNicknameChangeAt(changedAt);
  const nicknameLockedUntil =
    nextChange && !canChangeNickname(changedAt, new Date()) ? dayFmt.format(nextChange) : null;

  return (
    <>
      <header className="flex items-center gap-4 pt-2">
        <span className="flex size-16 flex-none items-center justify-center rounded-full bg-muted text-xl font-bold text-accent-foreground gamer:text-primary">
          {initials(user.name, user.email[0]?.toUpperCase())}
        </span>
        <div className="@container flex min-w-0 flex-1 flex-col gap-0.5">
          <h1 className="text-[length:min(24px,9cqw)] leading-tight font-bold tracking-[-0.02em] wrap-anywhere text-accent-foreground gamer:text-primary">
            @{user.nickname}
          </h1>
          <p className="text-[15px] leading-snug font-semibold wrap-break-word">{user.name || "Sin nombre"}</p>
          <span className="text-[13px] text-muted-foreground">
            {POSITION_LABEL[position]} · {groups.length} {groups.length === 1 ? "grupo" : "grupos"} · desde{" "}
            {monthFmt.format(new Date(user.createdAt))}
          </span>
        </div>
      </header>

      <LevelIndicator
        rating={user.rating ?? null}
        provisional={user.ratingProvisional ?? true}
        matchesPlayed={matchesPlayed}
      />

      {matchesPlayed === 0 && (
        <Button asChild variant="outline" size="lg">
          <Link href="/bienvenida?repetir=1">
            <RotateCcw aria-hidden="true" />
            Repetir la autoevaluación
          </Link>
        </Button>
      )}

      {totals && (
        <section aria-labelledby="numeros" className="flex flex-col gap-3">
          <h2 id="numeros" className="text-lg font-bold">
            Tus números
          </h2>
          <dl className="grid grid-cols-4 gap-2">
            {[
              ["Partidos", String(totals.matches)],
              ["G · E · P", `${totals.wins}·${totals.draws}·${totals.losses}`],
              ["Goles", String(totals.goals)],
              ["Asist.", String(totals.assists)],
              ["Golazos", String(totals.superGoals)],
              ["Paradones", String(totals.superSaves)],
              ["Nota media", totals.averageRating == null ? "–" : formatRating(Math.round(totals.averageRating * 10) / 10)],
              ["MVP", String(totals.mvps)],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col items-center gap-0.5 rounded-xl border bg-card px-1 py-2.5">
                <dd className="font-display text-2xl leading-none font-bold tabular-nums">{value}</dd>
                <dt className="text-center text-[11px] text-muted-foreground">{label}</dt>
              </div>
            ))}
          </dl>
          <p className="text-[13px] text-muted-foreground">
            En todos tus grupos. Compárate con los demás en las estadísticas de cada grupo.
          </p>
        </section>
      )}

      <section aria-labelledby="perfil-de-juego" className="flex flex-col gap-3">
        <h2 id="perfil-de-juego" className="text-lg font-bold">
          Perfil de juego
        </h2>
        <SkillsRadar profile={skills.get(user.id) ?? null} self />
      </section>

      <section aria-labelledby="evolucion" className="flex flex-col gap-3">
        <h2 id="evolucion" className="text-lg font-bold">
          Evolución del nivel
        </h2>
        <div className="rounded-2xl border bg-card p-4">
          <LevelChart points={timeline.map((h) => ({ at: h.at, rating: h.ratingAfter, isAssessment: !h.matchId }))} />
        </div>
        {recent.length > 0 && (
          <ul className="flex flex-col divide-y rounded-2xl border bg-card">
            {recent.map((h) => {
              const mine = h.team === "A" ? h.scoreA : h.scoreB;
              const theirs = h.team === "A" ? h.scoreB : h.scoreA;
              const outcome = mine == null || theirs == null ? "–" : mine > theirs ? "G" : mine === theirs ? "E" : "P";
              return (
                <li key={h.id}>
                  <Link href={`/partidos/${h.matchId}`} className="flex items-center gap-3 px-4 py-3">
                    <span
                      aria-label={outcome === "G" ? "Ganado" : outcome === "E" ? "Empate" : "Perdido"}
                      className={cn(
                        "flex size-8 flex-none items-center justify-center rounded-lg text-sm font-bold",
                        outcome === "G" && "bg-level-up/15 text-level-up",
                        outcome === "E" && "bg-muted text-muted-foreground",
                        outcome === "P" && "bg-level-down/15 text-level-down",
                      )}
                    >
                      {outcome}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[15px] font-medium tabular-nums">
                        {mine}–{theirs} · <span className="text-muted-foreground">{h.groupName}</span>
                      </span>
                      <span className="text-[13px] text-muted-foreground">
                        {formatShortDate(h.at)}
                        {h.bonus != null && h.bonus !== 0 && ` · notas ${h.bonus > 0 ? "+" : "−"}${Math.abs(h.bonus).toFixed(2)}`}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "font-display text-lg font-bold tabular-nums",
                        h.delta > 0 ? "text-level-up" : h.delta < 0 ? "text-level-down" : "text-muted-foreground",
                      )}
                    >
                      {h.delta > 0 ? "+" : h.delta < 0 ? "−" : "±"}
                      {Math.abs(h.delta).toFixed(2)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="datos" className="flex flex-col gap-3">
        <h2 id="datos" className="text-lg font-bold">
          Tus datos
        </h2>
        <ProfileForm
          defaults={{
            firstName: user.firstName ?? "",
            lastName: user.lastName ?? "",
            nickname: user.nickname ?? "",
            preferredPosition: position,
          }}
          email={user.email}
          nicknameLockedUntil={nicknameLockedUntil}
        />
      </section>

      <section aria-labelledby="contrasena" className="flex flex-col gap-3">
        <h2 id="contrasena" className="text-lg font-bold">
          Contraseña
        </h2>
        {/* Remount when a first password is created so the form switches to "change" mode. */}
        <PasswordForm key={String(withPassword)} hasPassword={withPassword} />
      </section>

      <NotificationSettings
        vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null}
        prefs={notificationPrefs}
        deviceCount={devices}
      />

      <ThemePicker saved={user.theme ?? "system"} />

      <SignOutButton />
    </>
  );
}
