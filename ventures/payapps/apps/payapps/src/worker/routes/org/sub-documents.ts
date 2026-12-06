// /api/orgs/:orgId/sub-documents: the W-9s and licenses the company collects from its own
// lower-tier subcontractors, with the open-job subs missing a W-9 or holding a lapsed license
// (services/sub-documents.ts), and the files kept with each (services/sub-document-files.ts).
// Every member reads and downloads; editors add, change, archive and delete. A W-9's file needs
// SUB_W9_FILE_CONSENT_FIELD=yes, since the signed form shows the sub's TIN.
import { subDocumentSchema, updateSubDocumentSchema } from "@shared/api/schemas";
import {
  ATTACHMENT_CATEGORIES,
  type AttachmentCategory,
  attachmentDisposition,
} from "@shared/attachments";
import { SUB_W9_FILE_CONSENT_FIELD } from "@shared/sub-documents";
import { Hono } from "hono";
import { badRequest } from "../../lib/errors";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { MAX_UPLOAD_REQUEST_BYTES } from "../../services/payapps/attachments";
import {
  addSubDocumentFile,
  deleteSubDocumentFile,
  getSubDocumentFile,
  listSubDocumentFiles,
} from "../../services/sub-document-files";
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

// The files kept with one record: every member lists and downloads, editors add and delete.
routes.get("/:id/attachments", async (c) =>
  c.json(await listSubDocumentFiles(c.var.ctx, c.var.tenant.orgId, c.req.param("id"))),
);

routes.post("/:id/attachments", editor, async (c) => {
  // Refuse an oversized body before buffering it.
  const length = Number(c.req.header("Content-Length") ?? "0");
  if (length > MAX_UPLOAD_REQUEST_BYTES) throw badRequest("The file is larger than 15 MB");
  if (!(c.req.header("Content-Type") ?? "").startsWith("multipart/form-data")) {
    throw badRequest("Send the file as multipart/form-data in a field named file");
  }
  const form = await c.req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Send the file in a field named file");
  const raw = String(form.get("category") ?? "backup");
  if (!(ATTACHMENT_CATEGORIES as readonly string[]).includes(raw)) {
    throw badRequest(`category must be one of ${ATTACHMENT_CATEGORIES.join(", ")}`);
  }
  const consent = form.get(SUB_W9_FILE_CONSENT_FIELD);
  const { orgId, userId } = c.var.tenant;
  const added = await addSubDocumentFile(
    c.var.ctx,
    orgId,
    c.req.param("id"),
    {
      file,
      category: raw as AttachmentCategory,
      consent: typeof consent === "string" ? consent : null,
    },
    userId,
  );
  return c.json(added, 201);
});

routes.get("/:id/attachments/:fileId", async (c) => {
  const { row, body } = await getSubDocumentFile(
    c.var.ctx,
    c.var.tenant.orgId,
    c.req.param("id"),
    c.req.param("fileId"),
  );
  return new Response(body, {
    headers: {
      "Content-Type": row.contentType,
      "Content-Length": String(row.sizeBytes),
      // RFC 6266: an ASCII fallback plus the exact UTF-8 name.
      "Content-Disposition": attachmentDisposition(row.fileName),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

routes.delete("/:id/attachments/:fileId", editor, async (c) => {
  await deleteSubDocumentFile(
    c.var.ctx,
    c.var.tenant.orgId,
    c.req.param("id"),
    c.req.param("fileId"),
  );
  return c.json({ ok: true });
});

export default routes;
