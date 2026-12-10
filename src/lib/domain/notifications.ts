import { formatEuros } from "./money";
import { formatDateTime, formatRelativeDay, formatTime, utcToZonedLocal, zonedLocalToUtc } from "./time";

/**
 * Push notifications (PRD §10 fase 4): the events players can be notified
 * about, their preference rules and the Spanish copy. Pure: the server sends
 * what these functions build.
 */

/** Keep in sync with `notificationKindEnum` in src/db/schema/app.ts. */
export const NOTIFICATION_KINDS = [
  "match_reminder",
  "signup_closing",
  "waitlist_promoted",
  "new_match",
  "payment_pending",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Labels for the profile switches. */
export const NOTIFICATION_LABEL: Record<NotificationKind, { title: string; hint: string }> = {
  match_reminder: { title: "Recordatorio del partido", hint: "Unas horas antes de un partido en el que estás apuntado." },
  signup_closing: { title: "Cierre de inscripción", hint: "Si aún no te has apuntado y quedan plazas." },
  waitlist_promoted: { title: "Plaza desde la lista de espera", hint: "Cuando alguien se borra y entras tú." },
  new_match: { title: "Nuevo partido en tu grupo", hint: "Cuando un admin convoca un partido." },
  payment_pending: { title: "Pago pendiente", hint: "El día después de un partido, si aún debes tu parte." },
};

export type NotificationPrefs = Partial<Record<NotificationKind, boolean>>;

/** Everything is on unless the player turned it off (missing key = on). */
export function isNotificationEnabled(prefs: NotificationPrefs | null | undefined, kind: NotificationKind) {
  return prefs?.[kind] !== false;
}

/** What the service worker shows (public/sw.js). */
export type PushPayload = {
  title: string;
  body: string;
  /** Page opened on tap; always one of ours. */
  url: string;
  /** Same tag = the newer notification replaces the older one on the device. */
  tag: string;
};

export type MatchInfo = {
  id: string;
  groupName: string;
  startsAt: Date;
  locationLabel: string;
};

/** "hoy", "mañana" or "el jue 19 nov" (Madrid calendar days). */
export function matchDay(d: Date, now = new Date()) {
  const rel = formatRelativeDay(d, now);
  return rel === "hoy" || rel === "mañana" ? rel : `el ${formatDateTime(d).split(", ")[0]}`;
}

/** "hoy a las 21:00", "mañana a las 21:00", "el jue 19 nov a las 21:00". */
export function matchWhen(d: Date, now = new Date()) {
  return `${matchDay(d, now)} a las ${formatTime(d)}`;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const matchUrl = (id: string) => `/partidos/${id}`;

export function matchReminderPush(m: MatchInfo, now = new Date()): PushPayload {
  return {
    title: `${capitalize(matchDay(m.startsAt, now))} juegas a las ${formatTime(m.startsAt)}`,
    body: `${m.groupName} · ${m.locationLabel}`,
    url: matchUrl(m.id),
    tag: `match-${m.id}`,
  };
}

export function signupClosingPush(
  m: MatchInfo & { signupDeadline: Date; spotsLeft: number },
  now = new Date(),
): PushPayload {
  const spots = m.spotsLeft === 1 ? "Queda 1 plaza" : `Quedan ${m.spotsLeft} plazas`;
  return {
    title: `La inscripción cierra ${matchWhen(m.signupDeadline, now)}`,
    body: `${m.groupName}, ${matchWhen(m.startsAt, now)}. ${spots}: ¿te apuntas?`,
    url: matchUrl(m.id),
    tag: `match-${m.id}`,
  };
}

export function waitlistPromotedPush(m: MatchInfo, now = new Date()): PushPayload {
  return {
    title: "¡Tienes plaza!",
    body: `Se ha liberado un sitio en ${m.groupName} (${matchWhen(m.startsAt, now)}) y ya estás apuntado.`,
    url: matchUrl(m.id),
    tag: `match-${m.id}`,
  };
}

export function newMatchPush(m: MatchInfo, now = new Date()): PushPayload {
  return {
    title: `Nuevo partido en ${m.groupName}`,
    body: `${capitalize(matchWhen(m.startsAt, now))} · ${m.locationLabel}. ¡Apúntate!`,
    url: matchUrl(m.id),
    tag: `match-${m.id}`,
  };
}

export function paymentPendingPush(m: MatchInfo & { amountDueCents: number }, now = new Date()): PushPayload {
  return {
    title: "Tienes un pago pendiente",
    body: `${formatEuros(m.amountDueCents)} del partido de ${m.groupName} (${formatRelativeDay(m.startsAt, now)}).`,
    url: matchUrl(m.id),
    tag: `payment-${m.id}`,
  };
}

/** Sent from the profile to check a device works. */
export const TEST_PUSH: PushPayload = {
  title: "¡Notificaciones activadas!",
  body: "Así te avisaremos de tus partidos en este dispositivo.",
  url: "/perfil",
  tag: "test",
};

// --- When the scheduled notifications are due (checked every ~15 min) -------

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** "Hoy juegas a las…": up to this long before kick-off. */
export const REMINDER_BEFORE_MS = 3 * HOUR;
/** "La inscripción cierra…": up to this long before the deadline… */
export const SIGNUP_CLOSING_BEFORE_MS = 6 * HOUR;
/** …but not right after "Nuevo partido" announced it. */
export const SIGNUP_CLOSING_MIN_AGE_MS = HOUR;
/** "Tienes un pago pendiente": the day after the match at this Madrid time… */
export const PAYMENT_REMINDER_LOCAL_TIME = "10:00";
/** …and only for this long, so old debts never all fire at once (e.g. right after a deploy). */
export const PAYMENT_REMINDER_WINDOW_MS = 3 * DAY;

export function reminderDue(startsAt: Date, now: Date) {
  const left = startsAt.getTime() - now.getTime();
  return left > 0 && left <= REMINDER_BEFORE_MS;
}

export function signupClosingDue(
  m: { signupDeadline: Date; createdAt: Date; confirmed: number; maxPlayers: number },
  now: Date,
) {
  const left = m.signupDeadline.getTime() - now.getTime();
  return (
    left > 0 &&
    left <= SIGNUP_CLOSING_BEFORE_MS &&
    now.getTime() - m.createdAt.getTime() >= SIGNUP_CLOSING_MIN_AGE_MS &&
    m.confirmed < m.maxPlayers
  );
}

/** The day after the match (Madrid calendar) at 10:00 Madrid time. */
export function paymentReminderAt(startsAt: Date) {
  const day = utcToZonedLocal(startsAt).slice(0, 10);
  const next = new Date(Date.parse(`${day}T00:00:00Z`) + DAY).toISOString().slice(0, 10);
  return zonedLocalToUtc(`${next}T${PAYMENT_REMINDER_LOCAL_TIME}`)!;
}

export function paymentReminderDue(startsAt: Date, now: Date) {
  const at = paymentReminderAt(startsAt).getTime();
  return now.getTime() >= at && now.getTime() < at + PAYMENT_REMINDER_WINDOW_MS;
}
