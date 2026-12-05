// /api/orgs/:orgId/export — every record the company keeps, as one ZIP (services/export/company-export.ts).
// Admins only: it carries every member's email and every job's figures. `?files=1` adds the
// attached files, up to EXPORT_FILE_BYTES_CAP.
import { Hono } from "hono";
import { requireRole } from "../../middleware/tenant";
import { buildCompanyExport } from "../../services/export/company-export";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();

routes.get("/", requireRole("admin"), async (c) => {
  const orgId = c.var.tenant.orgId;
  const withFiles = c.req.query("files") === "1";
  const out = await buildCompanyExport(c.var.ctx, orgId, { withFiles });
  c.var.ctx.logger.info("company_export", {
    orgId,
    withFiles,
    bytes: out.zip.byteLength,
    files: out.files.included,
  });
  return new Response(out.zip.slice().buffer, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${out.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
});

export default routes;
