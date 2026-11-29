// /api/orgs/:orgId/calendar — the signed-in member's own deadline calendar link for this company
// (services/payapps/calendar-feed.ts). Any member can make one for themselves (viewers read the
// same cash report and lists); nobody can make or see one for someone else. GET says whether one
// exists, POST makes a new link (shown once; the old one stops working), DELETE turns it off.
import { Hono } from "hono";
import {
  createCalendarFeed,
  deleteCalendarFeed,
  getCalendarFeed,
} from "../../services/payapps/calendar-feed";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();

routes.get("/", async (c) => {
  const { orgId, userId } = c.var.tenant;
  return c.json(await getCalendarFeed(c.var.ctx, orgId, userId));
});

routes.post("/", async (c) => {
  const { orgId, userId } = c.var.tenant;
  return c.json(await createCalendarFeed(c.var.ctx, orgId, userId), 201, {
    "Cache-Control": "no-store",
  });
});

routes.delete("/", async (c) => {
  const { orgId, userId } = c.var.tenant;
  await deleteCalendarFeed(c.var.ctx, orgId, userId);
  return c.json(await getCalendarFeed(c.var.ctx, orgId, userId));
});

export default routes;
