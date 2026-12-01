// The customer list. Mounted under /api/orgs/:orgId/customers behind requireOrg("viewer"); any
// member reads it, estimators save an address (services/customer-addresses.ts).
import { namedCustomerAddressSchema } from "@shared/api";
import { Hono } from "hono";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { listCustomers, saveNamedCustomerAddress } from "../../services/customer-addresses";
import type { AppEnv } from "../../types";

const est = requireRole("estimator");

export const customerRoutes = new Hono<AppEnv>()
  .get("/", async (c) => c.json(await listCustomers(c.var.ctx, c.var.tenant.orgId)))
  .put("/address", est, validate("json", namedCustomerAddressSchema), async (c) =>
    c.json(
      await saveNamedCustomerAddress(
        c.var.ctx,
        c.var.tenant.orgId,
        c.var.tenant.userId,
        c.req.valid("json"),
      ),
    ),
  );
