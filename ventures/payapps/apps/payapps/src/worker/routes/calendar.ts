// /api/calendar/:token.ics — a member's deadline calendar feed (services/payapps/calendar-feed.ts),
// fetched by a calendar app with no session. Mounted before the session middleware: the token is the
// credential. GET only, and it never changes anything a person sees; an unknown link answers 404.
import { Hono } from "hono";
import { calendarFeedIcs } from "../services/payapps/calendar-feed";
import type { AppEnv } from "../types";

const routes = new Hono<AppEnv>();

routes.get("/:file", async (c) => {
  const token = c.req.param("file").replace(/\.ics$/, "");
  const body = await calendarFeedIcs(c.var.ctx, token);
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="payapps-deadlines.ics"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
});

export default routes;
