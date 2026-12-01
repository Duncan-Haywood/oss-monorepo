// /api/orgs/:orgId/osha-log/cases/:caseId/incident-report — the OSHA 301 for a case on the 300 Log
// (services/payapps/osha-301.ts; fields and rules in src/shared/osha-301.ts). Health information about
// an employee, so editors only, like the log itself; viewers get 403.
//   GET      the report as typed, what is still blank and any PII warnings for fields 14 to 17
//   PUT      save the whole report
//   GET .pdf the printable equivalent form; ?copy=representative prints the case section only
import { osha301Schema } from "@shared/api/schemas";
import { Hono } from "hono";
import { z } from "zod";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { osha301FileName, osha301Pdf } from "../../services/export/osha-301-pdf";
import { getOsha301, osha301ForPdf, saveOsha301 } from "../../services/payapps/osha-301";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();
routes.use("*", requireRole("editor"));

const pdfQuery = z.object({ copy: z.enum(["full", "representative"]).optional() });

routes.get("/:caseId/incident-report", async (c) =>
  c.json(await getOsha301(c.var.ctx, c.var.tenant.orgId, c.req.param("caseId"))),
);

routes.put("/:caseId/incident-report", validate("json", osha301Schema), async (c) =>
  c.json(
    await saveOsha301(c.var.ctx, c.var.tenant.orgId, c.req.param("caseId"), c.req.valid("json")),
  ),
);

routes.get("/:caseId/incident-report.pdf", validate("query", pdfQuery), async (c) => {
  const copy = c.req.valid("query").copy ?? "full";
  const doc = await osha301ForPdf(c.var.ctx, c.var.tenant.orgId, c.req.param("caseId"));
  return new Response(osha301Pdf(doc, copy).slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${osha301FileName(doc.report, copy)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export default routes;
