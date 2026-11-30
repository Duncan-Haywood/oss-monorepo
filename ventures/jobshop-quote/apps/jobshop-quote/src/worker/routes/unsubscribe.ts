// /api/unsubscribe/onboarding?o=&u=&t= — the getting-started reminders' signed stop link
// (lib/unsubscribe-token.ts), no session needed. Mounted before the session middleware. Same shape
// as PayApps' routes/unsubscribe.ts.
// - GET says which shop the link is for and whether the reminders are still on. It never changes
//   anything: mail scanners and link previews fetch GET links.
// - POST turns them off. Mail providers send RFC 8058 one-click POSTs here from the List-Unsubscribe
//   header (body "List-Unsubscribe=One-Click", ignored: the query string carries the link), and the
//   /unsubscribe page sends the same POST when the member presses the button.
// A bad or missing signature answers 404, the same as an unknown link.
import { type Context, Hono } from "hono";
import { notFound } from "../lib/errors";
import { unsubscribeSecret, verifyUnsubscribe } from "../lib/unsubscribe-token";
import { reminderStopStatus, stopRemindersByLink } from "../services/onboarding-reminders";
import type { AppEnv } from "../types";

const routes = new Hono<AppEnv>();

async function link(c: Context<AppEnv>) {
  const orgId = c.req.query("o") ?? "";
  const userId = c.req.query("u") ?? "";
  const token = c.req.query("t") ?? "";
  const secret = unsubscribeSecret(c.env);
  if (!secret || !(await verifyUnsubscribe(secret, orgId, userId, token, "onboarding"))) {
    throw notFound("Unsubscribe link");
  }
  return { orgId, userId };
}

routes.get("/onboarding", async (c) => {
  const { orgId, userId } = await link(c);
  return c.json(await reminderStopStatus(c.var.ctx, orgId, userId));
});

routes.post("/onboarding", async (c) => {
  const { orgId, userId } = await link(c);
  await stopRemindersByLink(c.var.ctx, orgId, userId);
  c.var.ctx.logger.info("onboarding.reminders_stopped_by_link", { orgId });
  return c.json(await reminderStopStatus(c.var.ctx, orgId, userId));
});

export default routes;
