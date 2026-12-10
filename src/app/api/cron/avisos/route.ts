import { isCronAuthorized } from "@/server/cron";
import { sendDueNotifications } from "@/server/notification-service";

/**
 * Sends the push notifications that are due (PRD §10 fase 4): match
 * reminders, "sign-ups close soon" and pending payments. Called every ~15
 * minutes by GitHub Actions (.github/workflows/cron.yml); each notification
 * goes out once however often this runs.
 */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  return Response.json(await sendDueNotifications());
}
