// /api/orgs/:orgId/sub-certificates: the certificates of insurance the company collects from its own
// lower-tier subcontractors, with the open-job subcontracts that lack a current one
// (services/sub-certificates.ts). Every member reads; editors add, change, archive and delete.
import { subCertificateSchema, updateSubCertificateSchema } from "@shared/api/schemas";
import { Hono } from "hono";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import {
  createSubCertificate,
  deleteSubCertificate,
  listSubCertificates,
  updateSubCertificate,
} from "../../services/sub-certificates";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();
const editor = requireRole("editor");

routes.get("/", async (c) => c.json(await listSubCertificates(c.var.ctx, c.var.tenant.orgId)));

routes.post("/", editor, validate("json", subCertificateSchema), async (c) => {
  const { orgId, userId } = c.var.tenant;
  return c.json(await createSubCertificate(c.var.ctx, orgId, userId, c.req.valid("json")), 201);
});

routes.patch("/:id", editor, validate("json", updateSubCertificateSchema), async (c) =>
  c.json(
    await updateSubCertificate(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("id"),
      c.req.valid("json"),
    ),
  ),
);

routes.delete("/:id", editor, async (c) => {
  await deleteSubCertificate(c.var.ctx, c.var.tenant.orgId, c.req.param("id"));
  return c.json({ ok: true });
});

export default routes;
