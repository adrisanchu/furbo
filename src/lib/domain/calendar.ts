import type { LngLat } from "@/db/geography";

/**
 * "Añadir al calendario" (PRD §10 fase 4): an .ics event (Apple Calendar,
 * Outlook, most apps) and a prefilled Google Calendar link for a match.
 */

export type CalendarEvent = {
  /** Stable id, so re-adding the same match updates it instead of duplicating it. */
  uid: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  location: string;
  geo?: LngLat | null;
  description: string;
  url: string;
};

/** 20261210T200000Z */
export function icsDate(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** RFC 5545 TEXT escaping: backslash, semicolon, comma and newlines. */
export function icsEscape(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Folds a content line at 75 octets (UTF-8), continuing with CRLF + space. */
export function icsFold(line: string) {
  const bytes = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  for (const char of line) {
    const limit = parts.length ? 74 : 75; // continuation lines start with a space
    if (bytes.encode(current + char).length > limit) {
      parts.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function buildIcs(event: CalendarEvent, now = new Date()) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Futgrup//Partidos//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${icsDate(now)}`,
    `DTSTART:${icsDate(event.startsAt)}`,
    `DTEND:${icsDate(event.endsAt)}`,
    `SUMMARY:${icsEscape(event.title)}`,
    `LOCATION:${icsEscape(event.location)}`,
    ...(event.geo ? [`GEO:${event.geo.lat.toFixed(6)};${event.geo.lng.toFixed(6)}`] : []),
    `DESCRIPTION:${icsEscape(event.description)}`,
    `URL:${event.url}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsEscape(event.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

/** Google Calendar "create event" link, prefilled. */
export function googleCalendarUrl(event: CalendarEvent) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${icsDate(event.startsAt)}/${icsDate(event.endsAt)}`,
    location: event.location,
    details: event.description,
    ctz: "Europe/Madrid",
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** The calendar event for a match ("Fútbol 7 · Los del Jueves", with its place and duration). */
export function matchCalendarEvent(
  m: {
    id: string;
    groupName: string;
    formatLabel: string;
    startsAt: Date;
    durationMin: number;
    locationLabel: string;
    location?: LngLat | null;
  },
  url: string,
): CalendarEvent {
  return {
    uid: `match-${m.id}@futgrup.com`,
    title: `${m.formatLabel} · ${m.groupName}`,
    startsAt: m.startsAt,
    endsAt: new Date(m.startsAt.getTime() + m.durationMin * 60_000),
    location: m.locationLabel,
    geo: m.location ?? null,
    description: `Partido de ${m.groupName} en Futgrup. Apuntados, plazas y pagos: ${url}`,
    url,
  };
}
