// /api/orgs/:orgId/vendors — the company's subs and suppliers, grouped by company with every
// spelling saved on its jobs (services/payapps/vendors.ts). Every member reads; editors on Crew and
// up (with job costing, as commitments are) merge two spellings of one company into one.
import { vendorMergeSchema } from "@shared/api/schemas";
import { Hono } from "hono";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { assertJobCosting } from "../../services/billing";
import { form1099 } from "../../services/payapps/form-1099";
import { mergeVendorSpellings, vendorDirectory } from "../../services/payapps/vendors";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();

routes.get("/", async (c) => c.json(await vendorDirectory(c.var.ctx, c.var.tenant.orgId)));

// The year-end 1099-NEC worksheet: every member reads (src/shared/form-1099.ts).
routes.get("/1099", async (c) =>
  c.json(await form1099(c.var.ctx, c.var.tenant.orgId, c.req.query("year"))),
);

routes.post("/merge", requireRole("editor"), validate("json", vendorMergeSchema), async (c) => {
  await assertJobCosting(c.var.ctx, c.var.tenant.orgId);
  return c.json(await mergeVendorSpellings(c.var.ctx, c.var.tenant.orgId, c.req.valid("json")));
});

export default routes;
