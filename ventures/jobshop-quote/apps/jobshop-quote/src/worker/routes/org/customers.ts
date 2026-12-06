// Customers. Mounted under /api/orgs/:orgId behind requireOrg("viewer"): any member reads the list
// and its CSV; estimators save a customer's address and payment terms, and merge two spellings of
// one customer.
import {
  customerMergeSchema,
  customerUnmergeSchema,
  listedCustomerAddressSchema,
  listedCustomerTermsSchema,
} from "@shared/api";
import { Hono } from "hono";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import {
  customersCsv,
  listCustomers,
  mergeCustomers,
  saveListedCustomerAddress,
  saveListedCustomerTerms,
  unmergeCustomer,
} from "../../services/customers";
import type { AppEnv } from "../../types";

export const customerRoutes = new Hono<AppEnv>()
  .get("/", async (c) => c.json(await listCustomers(c.var.ctx, c.var.tenant.orgId)))
  .get("/customers.csv", async (c) => {
    const csv = customersCsv(await listCustomers(c.var.ctx, c.var.tenant.orgId));
    const day = c.var.ctx.now().toISOString().slice(0, 10);
    // A BOM so Excel opens accented customer names as UTF-8.
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="customers-${day}.csv"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  .put(
    "/address",
    requireRole("estimator"),
    validate("json", listedCustomerAddressSchema),
    async (c) =>
      c.json(
        await saveListedCustomerAddress(
          c.var.ctx,
          c.var.tenant.orgId,
          c.var.tenant.userId,
          c.req.valid("json"),
        ),
      ),
  )
  .put("/terms", requireRole("estimator"), validate("json", listedCustomerTermsSchema), async (c) =>
    c.json(
      await saveListedCustomerTerms(
        c.var.ctx,
        c.var.tenant.orgId,
        c.var.tenant.userId,
        c.req.valid("json"),
      ),
    ),
  )
  .post("/merge", requireRole("estimator"), validate("json", customerMergeSchema), async (c) =>
    c.json(
      await mergeCustomers(c.var.ctx, c.var.tenant.orgId, c.var.tenant.userId, c.req.valid("json")),
    ),
  )
  .delete("/merge", requireRole("estimator"), validate("json", customerUnmergeSchema), async (c) =>
    c.json(await unmergeCustomer(c.var.ctx, c.var.tenant.orgId, c.req.valid("json"))),
  );
