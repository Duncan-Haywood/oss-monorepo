// /api/calendar/<token>.ics: the estimated-tax due dates and amounts for a calendar app's subscription
// (services/books/estimate-calendar.ts). No session: the secret token in the path is the credential.
// Mounted before the origin check and the session middleware (calendar apps fetch from their own
// servers). A malformed, unknown or revoked token answers the same 404, so the route says nothing about
// which tokens exist. Pattern from apps/cmmc (routes/calendar.ts).
import { Hono } from "hono";
import { notFound } from "../lib/errors";
import { calendarForToken } from "../services/books/estimate-calendar";
import type { AppEnv } from "../types";

const routes = new Hono<AppEnv>();

routes.get("/:file", async (c) => {
  const file = c.req.param("file");
  const token = file.endsWith(".ics") ? file.slice(0, -4) : "";
  const ics = token ? await calendarForToken(c.var.ctx, token) : null;
  if (ics === null) throw notFound("Calendar");
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="estimated-tax.ics"',
      "Cache-Control": "private, no-store",
      // The token is in the path: keep it out of search indexes and referrers.
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    },
  });
});

export default routes;
