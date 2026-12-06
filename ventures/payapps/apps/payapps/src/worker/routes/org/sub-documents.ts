// /api/orgs/:orgId/sub-documents: the W-9s and licenses the company collects from its own
// lower-tier subcontractors, with the open-job subs missing a W-9 or holding a lapsed license
// (services/sub-documents.ts). Every member reads; editors add, change, archive and delete.
import { subDocumentSchema, updateSubDocumentSchema } from "@shared/api/schemas";
import { Hono } from "hono";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import {
  createSubDocument,
  deleteSubDocument,
  listSubDocuments,
  updateSubDocument,
} from "../../services/sub-documents";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();
const editor = requireRole("editor");

routes.get("/", async (c) => c.json(await listSubDocuments(c.var.ctx, c.var.tenant.orgId)));

routes.post("/", editor, validate("json", subDocumentSchema), async (c) => {
  const { orgId, userId } = c.var.tenant;
  return c.json(await createSubDocument(c.var.ctx, orgId, userId, c.req.valid("json")), 201);
});

routes.patch("/:id", editor, validate("json", updateSubDocumentSchema), async (c) =>
  c.json(
    await updateSubDocument(c.var.ctx, c.var.tenant.orgId, c.req.param("id"), c.req.valid("json")),
  ),
);

routes.delete("/:id", editor, async (c) => {
  await deleteSubDocument(c.var.ctx, c.var.tenant.orgId, c.req.param("id"));
  return c.json({ ok: true });
});

export default routes;
