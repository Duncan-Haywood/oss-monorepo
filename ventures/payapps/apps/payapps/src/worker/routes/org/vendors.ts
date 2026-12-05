// /api/orgs/:orgId/vendors — the company's subs and suppliers, grouped by company with every
// spelling saved on its jobs (services/payapps/vendors.ts). Every member reads; editors on Crew and
// up (with job costing, as commitments are) merge two spellings of one company into one.
import { vendorMergeSchema } from "@shared/api/schemas";
import { Hono } from "hono";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { assertJobCosting } from "../../services/billing";
import { mergeVendorSpellings, vendorDirectory } from "../../services/payapps/vendors";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();

routes.get("/", async (c) => c.json(await vendorDirectory(c.var.ctx, c.var.tenant.orgId)));

routes.post("/merge", requireRole("editor"), validate("json", vendorMergeSchema), async (c) => {
  await assertJobCosting(c.var.ctx, c.var.tenant.orgId);
  return c.json(await mergeVendorSpellings(c.var.ctx, c.var.tenant.orgId, c.req.valid("json")));
});

export default routes;
