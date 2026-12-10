import { isCronAuthorized } from "@/server/cron";
import { closeDueMatches, notifyBelowMinimum } from "@/server/match-service";
import { closeDueRatings } from "@/server/rating-bonus-service";

/**
 * Closes matches whose sign-up deadline has passed and emails admins when a
 * match didn't reach its minimum (PRD §5.4).
 *
 * Triggered daily by Vercel Cron (vercel.json) and every ~15 minutes by
 * GitHub Actions (.github/workflows/cron.yml), so matches close soon after their
 * deadline. Matches also close lazily when someone opens the app.
 */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) return new Response("Unauthorized", { status: 401 });

  const { closed, belowMinimum } = await closeDueMatches();
  await notifyBelowMinimum(belowMinimum);
  const ratings = await closeDueRatings();
  return Response.json({ closed, belowMinimum: belowMinimum.length, ratingsClosed: ratings.closed });
}
