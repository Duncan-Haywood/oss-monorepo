import { updateCompanySchema } from "@shared/api/schemas";
import { Hono } from "hono";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { getCompany, updateCompany } from "../../services/company";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();

routes.get("/", async (c) => c.json(await getCompany(c.var.ctx, c.var.tenant.orgId)));

routes.patch("/", requireRole("admin"), validate("json", updateCompanySchema), async (c) =>
  c.json(await updateCompany(c.var.ctx, c.var.tenant, c.req.valid("json"))),
);

export default routes;
