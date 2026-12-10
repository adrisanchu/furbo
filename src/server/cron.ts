import "server-only";

/**
 * Scheduled endpoints (`/api/cron/*`) are plain GETs with
 * `Authorization: Bearer $CRON_SECRET`, so Vercel Cron, GitHub Actions or any
 * other scheduler can call them (PRD §8: avoid Vercel lock-in). Without a
 * secret they only answer in local development.
 */
export function isCronAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  return secret
    ? request.headers.get("authorization") === `Bearer ${secret}`
    : process.env.NODE_ENV === "development";
}
