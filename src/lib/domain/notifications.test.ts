import { describe, expect, it } from "vitest";
import { formatEuros } from "./money";
import {
  isNotificationEnabled,
  paymentReminderAt,
  paymentReminderDue,
  reminderDue,
  signupClosingDue,
  matchReminderPush,
  matchWhen,
  newMatchPush,
  paymentPendingPush,
  signupClosingPush,
  waitlistPromotedPush,
} from "./notifications";

// Thursday 10 Dec 2026, 12:00 in Madrid (UTC+1).
const now = new Date("2026-12-10T11:00:00Z");
const match = {
  id: "m1",
  groupName: "Los del Jueves",
  startsAt: new Date("2026-12-10T20:00:00Z"), // 21:00 Madrid, today
  locationLabel: "Pabellón Municipal Norte, Madrid",
};

describe("isNotificationEnabled", () => {
  it("treats a missing preference as on", () => {
    expect(isNotificationEnabled({}, "new_match")).toBe(true);
    expect(isNotificationEnabled(null, "new_match")).toBe(true);
    expect(isNotificationEnabled({ new_match: true }, "new_match")).toBe(true);
    expect(isNotificationEnabled({ new_match: false }, "new_match")).toBe(false);
    expect(isNotificationEnabled({ new_match: false }, "match_reminder")).toBe(true);
  });
});

describe("matchWhen", () => {
  it("says today, tomorrow or the date, in Madrid time", () => {
    expect(matchWhen(match.startsAt, now)).toBe("hoy a las 21:00");
    expect(matchWhen(new Date("2026-12-11T20:00:00Z"), now)).toBe("mañana a las 21:00");
    expect(matchWhen(new Date("2026-12-17T20:00:00Z"), now)).toBe("el jue 17 dic a las 21:00");
    // 23:30 UTC is already tomorrow in Madrid.
    expect(matchWhen(new Date("2026-12-10T23:30:00Z"), now)).toBe("mañana a las 00:30");
  });
});

describe("push copy", () => {
  it("reminds about today's match", () => {
    expect(matchReminderPush(match, now)).toEqual({
      title: "Hoy juegas a las 21:00",
      body: "Los del Jueves · Pabellón Municipal Norte, Madrid",
      url: "/partidos/m1",
      tag: "match-m1",
    });
  });

  it("nudges before sign-ups close", () => {
    const push = signupClosingPush(
      { ...match, startsAt: new Date("2026-12-11T20:00:00Z"), signupDeadline: new Date("2026-12-10T17:00:00Z"), spotsLeft: 1 },
      now,
    );
    expect(push.title).toBe("La inscripción cierra hoy a las 18:00");
    expect(push.body).toBe("Los del Jueves, mañana a las 21:00. Queda 1 plaza: ¿te apuntas?");
    expect(signupClosingPush({ ...match, signupDeadline: now, spotsLeft: 3 }, now).body).toContain("Quedan 3 plazas");
  });

  it("announces a spot from the waitlist and a new match", () => {
    expect(waitlistPromotedPush(match, now).body).toBe(
      "Se ha liberado un sitio en Los del Jueves (hoy a las 21:00) y ya estás apuntado.",
    );
    expect(newMatchPush({ ...match, startsAt: new Date("2026-12-17T20:00:00Z") }, now)).toMatchObject({
      title: "Nuevo partido en Los del Jueves",
      body: "El jue 17 dic a las 21:00 · Pabellón Municipal Norte, Madrid. ¡Apúntate!",
    });
  });

  it("reminds about a pending payment with its own tag", () => {
    const push = paymentPendingPush({ ...match, startsAt: new Date("2026-12-09T20:00:00Z"), amountDueCents: 750 }, now);
    expect(push.body).toBe(`${formatEuros(750)} del partido de Los del Jueves (ayer).`);
    expect(push.tag).toBe("payment-m1");
  });
});

describe("scheduled notifications", () => {
  const h = (n: number) => new Date(now.getTime() + n * 3_600_000);

  it("reminds in the 3 hours before kick-off", () => {
    expect(reminderDue(h(3), now)).toBe(true);
    expect(reminderDue(h(0.25), now)).toBe(true);
    expect(reminderDue(h(3.1), now)).toBe(false);
    expect(reminderDue(h(-0.1), now)).toBe(false);
  });

  it("nudges before the deadline only with free spots and not right after creating the match", () => {
    const base = { signupDeadline: h(5), createdAt: h(-2), confirmed: 9, maxPlayers: 10 };
    expect(signupClosingDue(base, now)).toBe(true);
    expect(signupClosingDue({ ...base, signupDeadline: h(7) }, now)).toBe(false);
    expect(signupClosingDue({ ...base, signupDeadline: h(-1) }, now)).toBe(false);
    expect(signupClosingDue({ ...base, confirmed: 10 }, now)).toBe(false);
    expect(signupClosingDue({ ...base, createdAt: h(-0.5) }, now)).toBe(false);
  });

  it("asks for payment the next morning in Madrid, for three days", () => {
    // Played Wed 9 Dec at 21:00 Madrid → reminder Thu 10 Dec at 10:00 Madrid (09:00 UTC).
    const played = new Date("2026-12-09T20:00:00Z");
    expect(paymentReminderAt(played).toISOString()).toBe("2026-12-10T09:00:00.000Z");
    expect(paymentReminderDue(played, new Date("2026-12-10T08:59:00Z"))).toBe(false);
    expect(paymentReminderDue(played, new Date("2026-12-10T09:00:00Z"))).toBe(true);
    expect(paymentReminderDue(played, new Date("2026-12-13T08:59:00Z"))).toBe(true);
    expect(paymentReminderDue(played, new Date("2026-12-13T09:00:00Z"))).toBe(false);
    // A late match (00:30 Madrid on the 10th) counts as the 10th: reminder on the 11th.
    expect(paymentReminderAt(new Date("2026-12-09T23:30:00Z")).toISOString()).toBe("2026-12-11T09:00:00.000Z");
    // Summer time (UTC+2): 10:00 Madrid is 08:00 UTC.
    expect(paymentReminderAt(new Date("2026-07-01T19:00:00Z")).toISOString()).toBe("2026-07-02T08:00:00.000Z");
  });
});
