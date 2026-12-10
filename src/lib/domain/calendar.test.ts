import { describe, expect, it } from "vitest";
import { buildIcs, googleCalendarUrl, icsDate, icsEscape, icsFold, type CalendarEvent } from "./calendar";

const event: CalendarEvent = {
  uid: "m1@futgrup.com",
  title: "Fútbol 7 · Los del Jueves",
  startsAt: new Date("2026-12-11T20:00:00Z"),
  endsAt: new Date("2026-12-11T21:00:00Z"),
  location: "Pabellón Municipal Norte, Madrid",
  geo: { lng: -3.6883, lat: 40.4893 },
  description: "Partido convocado en Futgrup.\nhttps://futgrup.com/partidos/m1",
  url: "https://futgrup.com/partidos/m1",
};

describe("ics helpers", () => {
  it("formats UTC dates", () => {
    expect(icsDate(new Date("2026-12-11T20:00:00.000Z"))).toBe("20261211T200000Z");
  });

  it("escapes text", () => {
    expect(icsEscape("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });

  it("folds long lines at 75 octets, counting UTF-8 bytes", () => {
    const folded = icsFold(`SUMMARY:${"á".repeat(60)}`);
    const lines = folded.split("\r\n");
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(lines.slice(1).every((l) => l.startsWith(" "))).toBe(true);
    expect(lines.map((l, i) => (i ? l.slice(1) : l)).join("")).toBe(`SUMMARY:${"á".repeat(60)}`);
    expect(icsFold("SHORT:ok")).toBe("SHORT:ok");
  });
});

describe("buildIcs", () => {
  it("builds one event with CRLF lines, location, geo and an alarm", () => {
    const ics = buildIcs(event, new Date("2026-12-10T12:00:00Z"));
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/);
    const lines = ics.split("\r\n");
    expect(lines).toContain("UID:m1@futgrup.com");
    expect(lines).toContain("DTSTAMP:20261210T120000Z");
    expect(lines).toContain("DTSTART:20261211T200000Z");
    expect(lines).toContain("DTEND:20261211T210000Z");
    expect(lines).toContain("SUMMARY:Fútbol 7 · Los del Jueves");
    expect(lines).toContain("LOCATION:Pabellón Municipal Norte\\, Madrid");
    expect(lines).toContain("GEO:40.489300;-3.688300");
    expect(lines).toContain("TRIGGER:-PT1H");
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
  });

  it("omits GEO without a point", () => {
    expect(buildIcs({ ...event, geo: null })).not.toContain("GEO:");
  });
});

describe("googleCalendarUrl", () => {
  it("prefills title, UTC dates, place and details", () => {
    const url = new URL(googleCalendarUrl(event));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe("Fútbol 7 · Los del Jueves");
    expect(url.searchParams.get("dates")).toBe("20261211T200000Z/20261211T210000Z");
    expect(url.searchParams.get("location")).toBe("Pabellón Municipal Norte, Madrid");
  });
});
