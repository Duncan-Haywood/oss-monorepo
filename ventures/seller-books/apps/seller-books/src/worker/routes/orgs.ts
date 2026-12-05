// Create / list orgs (a seller's business; several people can share one). Deleting an org removes all
// of its rows (ON DELETE CASCADE from organization).
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { member, organization } from "../db/schema";
import { newId } from "../lib/ids";
import { validate } from "../lib/validate";
import { requireCurrentTerms } from "../middleware/legal";
import { requireUser } from "../middleware/session";
import { createSampleShop } from "../services/books/sample-shop";
import type { AppEnv } from "../types";

const routes = new Hono<AppEnv>();
routes.use("*", requireUser);

// Creating a shop is the first use of the books: the current Terms must be accepted first.
routes.post(
  "/",
  requireCurrentTerms,
  validate("json", z.object({ name: z.string().trim().min(1).max(120) })),
  async (c) => {
    const user = c.var.user;
    if (!user) throw new Error("unreachable");
    const { name } = c.req.valid("json");
    const orgId = newId("org");
    await c.var.ctx.db.batch([
      c.var.ctx.db.insert(organization).values({ id: orgId, name, slug: orgId }),
      c.var.ctx.db
        .insert(member)
        .values({ id: newId("mem"), organizationId: orgId, userId: user.id, role: "owner" }),
    ]);
    return c.json({ orgId }, 201);
  },
);

// A sample shop of made-up sales to try the books on (services/books/sample-shop.ts). One per user:
// asking again answers the one already made (200) instead of making another.
routes.post("/sample", requireCurrentTerms, async (c) => {
  const user = c.var.user;
  if (!user) throw new Error("unreachable");
  const result = await createSampleShop(c.var.ctx, user.id);
  return c.json(result, result.created ? 201 : 200);
});

routes.get("/", async (c) => {
  const user = c.var.user;
  if (!user) throw new Error("unreachable");
  const items = await c.var.ctx.db
    .select({ id: organization.id, name: organization.name, role: member.role })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, user.id));
  return c.json({ items });
});

export default routes;
