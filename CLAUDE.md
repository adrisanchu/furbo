# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

Futgrup (https://futgrup.com) is a mobile-first PWA for organising football matches among friends (groups, sign-ups, splitting the pitch cost, player level). Next.js 16 App Router · React 19 · Tailwind v4 + shadcn/ui · Drizzle ORM on Neon Postgres + PostGIS · Better Auth · Resend · Vitest. Node 24, pnpm 10. The README (in Spanish) covers setup, deployment and the match rules in detail. The project was called Furbo: the repo, the local folder and the seed data (`@furbo.test`, `furbo-dev-1234`, the reserved `furbo` nickname) keep that name on purpose; everything user-facing says Futgrup.

## Commands

```bash
pnpm dev                     # Next dev server on :3000
pnpm lint                    # eslint
pnpm typecheck               # next typegen && tsc --noEmit
pnpm test                    # vitest run (src/**/*.test.ts, node env)
pnpm test src/lib/domain/money.test.ts   # single file
pnpm test -t "waitlist"      # filter by test name
pnpm build
pnpm db:generate             # migration from src/db/schema
pnpm db:migrate              # apply migrations (prefers DATABASE_URL_UNPOOLED)
pnpm db:seed                 # test data: 8 users @furbo.test / furbo-dev-1234
```

CI (`.github/workflows/ci.yml`) runs lint → typecheck → test → build. Vercel runs `pnpm vercel-build` (= `drizzle-kit migrate && next build`), so merged migrations hit that environment's database on deploy.

## Environment / database safety

- `.env` may point at the **production** Neon branch; `.env.local` is the dev branch. drizzle-kit auto-loads `.env`, so `drizzle.config.ts` and `src/db/seed.ts` re-load `.env.local` with `override: true`. `db:migrate` prints the target host — check it before migrating or seeding.
- Ad-hoc scripts that import server code: `tsx --env-file=.env.local --conditions=react-server <file>` (the condition stubs out `server-only`).
- Every environment (local dev, previews, production) runs on Neon branches; there is no local Docker database. The `pg` driver path in `src/db/client.ts` is kept for a future VPS.
- Without `RESEND_API_KEY`, emails (magic links, resets, below-minimum alerts) are logged to the server console. In production `EMAIL_FROM` must be on a Resend-verified domain (`onboarding@resend.dev` only reaches the account owner). Better Auth swallows send errors from its email callbacks (anti-enumeration), so failed deliveries only show in the logs. Production sends as `Futgrup <no-reply@mail.futgrup.com>` (`mail.futgrup.com` verified in Resend, eu-west-1).
- drizzle-kit emits `"geography(Point, 4326)"` quoted; remove the quotes by hand in any new migration touching geography columns (see `drizzle/0001_init.sql`).

## Architecture

Layered, with dependencies pointing inward:

1. **`src/lib/domain/`** — pure functions, unit-tested: money (all amounts in **cents**, per-player price rounds up), level, match rules (`planJoin` / `planWithdraw` return a plan instead of touching the DB), and time. All times are entered and shown as **Europe/Madrid** wall time (`zonedLocalToUtc` etc. for `datetime-local` inputs).
2. **`src/lib/validation/`** — Zod v4 schemas shared by client forms and Server Actions (`*FormSchema` + `to*Values` converters from form shape to DB values).
3. **`src/server/`** (all `server-only`):
   - `actions/*.ts` — `"use server"` mutations. Every action wraps its body in `runAction()` (`server/action.ts`), which returns `ActionResult<T>` = `{ ok: true, data } | { ok: false, error }`. Throw `ActionError` for user-facing Spanish messages; ZodErrors become their first issue message; anything else is logged and genericised. Validate ids with `idSchema`, authorise with `requireMember` / `requireAdmin` (`server/authz.ts`), and call `refresh()` from `next/cache` after writes.
   - `match-service.ts` — applies domain plans inside `db.transaction` after locking the match row (`SELECT … FOR UPDATE` via `lockMatch`). Any sign-up/withdraw/close logic must go through here to stay race-safe.
   - `report-service.ts` — the match report ("acta"): replaces the line-up/stats in `match_players` and, with a result, applies the team Elo (`lib/domain/elo.ts`) to `users.rating` + `rating_history`, all under the same match lock. Corrections revert that match's deltas first. Line-up players without a confirmed sign-up become payers (`match_signups.added_in_report`) and the court price is re-split among everyone who owes (`lib/domain/report-payments.ts`); corrections undo those additions.
   - Ratings (phase 2b): `actions/ratings.ts` upserts `player_ratings` (halves 0–20); `queries.ts` `playerTotals()` aggregates stats, ratings and MVPs per player for a group/user/date range in one SQL query (MVP tie-breaks must match `pickMvp` in `lib/domain/ratings.ts`); `lib/domain/leaderboards.ts` turns totals into rankings.
   - `rating-bonus-service.ts` (phase 2c): when a played match's 48 h ratings window is over, applies the ratings bonus (`lib/domain/rating-bonus.ts`, others' ratings only) as `rating_history` rows with `source = 'ratings'` and sets `matches.ratings_closed_at`. Run lazily from `(app)/layout.tsx` and from the cron, like match closing. Report corrections revert both sources and reopen ratings.
   - Scoreboard & skills (issues #4/#5): `lib/domain/scoreboard.ts` turns `match_players` counts into scorers per side (own goals to the other side); `/partidos/[id]/imagen` renders the member-only share PNG. The skills radar is the level broken down: axis = level + offset, offsets sum to zero, so its average is always the level (`lib/domain/skills.ts` `skillBreakdown`). The starting shape blends the self-assessment with the legacy 1–5 `player_skill_votes` (read-only); teammates then send relative nudges (−2…+2, `player_skill_nudges`, saved by `rateMatch`) that become zero-sum `player_skill_shifts` when ratings close (`server/skill-service.ts`, called from `applyRatingBonus`; report corrections delete the match's shifts). Nudges never touch the level. Nobody can rate themselves (check constraints on `player_ratings` and both skill vote tables).
   - Level display: stored 1.0–10.0, always shown 10–100 via `formatLevel` / `formatLevelDelta` (`lib/domain/level.ts`); inputs (onboarding adjustment, group reference level) use the display scale.
   - `queries.ts` — read queries for pages; `geocode.ts` — Nominatim with a DB cache (fallback for free-text places).
   - Public group search (phase 3): `publicGroups(userId, filters)` filters by distance (PostGIS `ST_DWithin`, ordered by `<->`) and computed level; filters are parsed from the URL by `lib/domain/discovery.ts` (coords rounded to ~1 km in the browser). UI: `(app)/grupos/discovery-filters.tsx` + `components/app/groups-map.tsx`. Raw SQL fragments over `groups` must name `"groups"."id"` by hand (single-table selects render `${groups.id}` unqualified).
   - Places & maps: `photon.ts` queries Photon (Komoot) for suggestions (failures return `{ ok: false }` → `/api/geo/buscar` answers 503 `unavailable`, and the combobox offers an explicit Nominatim search via `?modo=exacto` / `geocode.ts` `searchNominatim`; never call Nominatim per keystroke, its policy forbids autocomplete), only through the signed-in proxies `api/geo/buscar` and `api/geo/reverse` (players' IPs never reach a third party); `lib/domain/geo.ts` formats the results. Forms use `components/form/place-field.tsx`, which sets a label plus an optional point (`basePoint` / `locationPoint`); actions save the point when present and otherwise geocode the label. `components/app/location-map.tsx` and `groups-map.tsx` lazy-load MapLibre + OpenFreeMap (client only); shared setup in `components/app/maplibre.ts`. The suggestions input is `components/form/place-combobox.tsx`. MapLibre's worker is emitted with `new URL(…, import.meta.url)` and `setWorkerUrl` (Turbopack can't find it next to the bundle).
4. **`src/app/`** — route groups `(auth)` (public sign-in/up/reset/invitations), `(onboarding)` (`/bienvenida` level self-assessment), `(app)` (signed-in area), `(public)` (no login: `/g/[id]` public group page + its OG image; never shows member names, 404 for private groups). Pages are server components that call `requireUser()` and `queries`; forms are client components using react-hook-form + `zodResolver(sharedSchema)`, calling the action and showing `sonner` toasts based on `result.ok`.

### Cross-cutting

- **Identity:** users have `firstName`, `lastName` and a unique lowercase `nickname` (`src/lib/domain/nickname.ts`). Sign-up sends them to Better Auth, whose `databaseHooks.user.create.before` validates them; `update.before` rejects identity changes through Better Auth's `/update-user`, so they only change via `updateProfile` (30-day nickname rule). Users without a nickname (magic link) are sent to `/bienvenida` to complete it.
- **Ownership & plans:** `groups.owner_id` is the owner (always admin, can't be demoted or removed, only one who deletes or transfers — `requireOwner`). Group creation is limited by `users.plan` via `checkGroupQuota` (`src/lib/domain/plans.ts`): free = 2 public groups, premium = 10 of any kind.

- **Auth:** Better Auth (`src/lib/auth.ts`, client in `auth-client.ts`, handler at `api/auth/[...all]`). `src/proxy.ts` (Next 16's replacement for middleware) only checks the cookie exists and redirects to `/entrar?next=…`; the real check is `requireUser()` / `getSession()` in `src/lib/session.ts`, which every page and action must call. Signed-in users are bounced away from auth pages in the auth layout, not in the proxy (stale cookies would loop). Passwords: `/recuperar` → `/restablecer` (Better Auth reset, also creates a first password for magic-link accounts); `/perfil` uses `updatePassword` (`actions/profile.ts`), which calls `auth.api.changePassword` or the server-only `auth.api.setPassword` depending on `hasPassword()`. Every change sends `sendPasswordChangedEmail`.
- **Match auto-closing:** overdue open matches are closed lazily in `(app)/layout.tsx` on every signed-in request, by the daily Vercel cron `/api/cron/cerrar-partidos` (`vercel.json`) and every 15 min by GitHub Actions (`.github/workflows/cron.yml`, secret `CRON_SECRET` + variable `APP_URL`). All use `closeDueMatches()`; cron routes check `isCronAuthorized()` (`server/cron.ts`).
- **Notifications (phase 4):** `server/notification-service.ts`: `notifyWaitlistPromoted` (called via `after()` from `leaveMatch`, the only promotion path) and `notifyNewMatch` (after `createMatch`), plus `sendDueNotifications()` for reminders / sign-up closing / payments, run by `/api/cron/avisos`. Timed sends claim `notifications_sent` rows first (insert … on conflict do nothing returning), so overlapping runs never double-send. Timing rules are pure in `lib/domain/notifications.ts`.
- **DB client:** `src/db/client.ts` picks `@neondatabase/serverless` for `*.neon.tech` URLs (WebSockets, needed for interactive transactions) and `pg` otherwise; both are typed as `NodePgDatabase`. Schema lives in `src/db/schema/` (`auth.ts` = Better Auth tables, `app.ts` = domain tables); PostGIS points use the custom type in `src/db/geography.ts`.
- **App URL:** `src/lib/app-url.ts` derives the public origin from Vercel system env vars; `BETTER_AUTH_URL` overrides it (production sets it to `https://futgrup.com`). Use `absoluteUrl()` for links in emails.
- **Theming:** `dark` / `light` / `gamer` themes via `next-themes` with `[data-theme=…]` tokens in `globals.css`; the user's choice is persisted in `users.theme` and synced by `components/app/theme-sync.tsx`. Custom utilities: `halo`, `halo-border`, `halo-pulse`, `font-display`.
- **Owner alerts & calendar (phase 4):** `server/owner-alerts.ts` emails `ADMIN_NOTIFY_EMAIL` on new sign-ups (Better Auth `databaseHooks.user.create.after`, via `after()`) and new groups (after `createGroup`); players get no new emails. `lib/domain/calendar.ts` builds the .ics (RFC 5545 escaping/folding, served by `/partidos/[id]/calendario` for members) and the Google Calendar link; `components/app/add-to-calendar.tsx` on the match page.
- **Push (phase 4):** `server/push.ts` `sendPush(userIds, payload, { kind })` fans out to `push_subscriptions` (one row per device), filters by `users.notification_prefs` (missing key = on, `lib/domain/notifications.ts`, which also builds the Spanish copy), drops 404/410 devices and never throws; without VAPID keys it only logs. `notifications_sent` (PK user+kind+match) is the idempotency log for scheduled sends. Profile UI: `(app)/perfil/notification-settings.tsx` + `components/app/push-device.ts`; sign-out unsubscribes the device first.
- **PWA (phase 4):** `src/app/manifest.ts` + icons from `scripts/generate-icons.tsx`; `public/sw.js` (push + notificationclick only, no offline caching; served no-cache via `next.config.ts` headers) is registered by `components/app/service-worker.tsx` in the root layout, which also imports `install-event.ts` so Chrome's early `beforeinstallprompt` is caught before the lazily loaded install card (`install-prompt.tsx`, on `/inicio`) mounts.
- `next.config.ts` uses `output: "standalone"` so the app can also run on a VPS. Cache Components are deliberately off (nearly every page is per-user).

## Conventions

- UI copy, routes (`/grupos`, `/partidos`, `/crear`…) and user-facing errors are in **Spanish**; code, identifiers and comments are in English.
- Comments reference PRD sections (e.g. "PRD §5.4"); the PRD itself is not in the repo.
- `src/components/ui/` is shadcn/ui (generated; `components.json`). Futgrup-specific pieces go in `src/components/app/`, form field wrappers in `src/components/form/`.
- Import alias `@/` → `src/`.
