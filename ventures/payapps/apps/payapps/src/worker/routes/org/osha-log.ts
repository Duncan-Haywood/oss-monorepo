// /api/orgs/:orgId/osha-log — the company's OSHA 300 Log and 300A summary
// (services/payapps/osha-log.ts; rules in src/shared/osha-log.ts). The cases are health information
// about employees, so only editors read or write them; viewers get 403.
import { oshaCaseSchema, oshaYearSchema, updateOshaCaseSchema } from "@shared/api/schemas";
import { Hono } from "hono";
import { badRequest } from "../../lib/errors";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { osha300aFileName, osha300aPdf } from "../../services/export/osha-300a-pdf";
import {
  createOshaCase,
  deleteOshaCase,
  oshaLog,
  oshaLogCsv,
  saveOshaYear,
  updateOshaCase,
} from "../../services/payapps/osha-log";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();
routes.use("*", requireRole("editor"));

function parseYear(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === "") return fallback;
  if (!/^\d{4}$/.test(raw)) throw badRequest("year must be four digits");
  const y = Number(raw);
  if (y < 2000 || y > 2100) throw badRequest("year must be between 2000 and 2100");
  return y;
}

routes.get("/", async (c) => {
  const year = parseYear(c.req.query("year"), c.var.ctx.now().getUTCFullYear());
  return c.json(await oshaLog(c.var.ctx, c.var.tenant.orgId, year));
});

routes.get("/:year{[0-9]{4}\\.csv}", async (c) => {
  const year = parseYear(c.req.param("year").slice(0, 4), 0);
  const csv = await oshaLogCsv(c.var.ctx, c.var.tenant.orgId, year);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="osha-300-log-${year}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

// The year's 300A summary as a page to certify and post (services/export/osha-300a-pdf.ts). Totals
// only, no names, but still behind the editor gate with the rest of the log.
routes.get("/:year{[0-9]{4}-300a\\.pdf}", async (c) => {
  const year = parseYear(c.req.param("year").slice(0, 4), 0);
  const pdf = osha300aPdf(await oshaLog(c.var.ctx, c.var.tenant.orgId, year));
  return new Response(pdf.slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${osha300aFileName(year)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

routes.post("/cases", validate("json", oshaCaseSchema), async (c) => {
  const { orgId, userId } = c.var.tenant;
  return c.json(await createOshaCase(c.var.ctx, orgId, userId, c.req.valid("json")), 201);
});

routes.patch("/cases/:id", validate("json", updateOshaCaseSchema), async (c) =>
  c.json(
    await updateOshaCase(c.var.ctx, c.var.tenant.orgId, c.req.param("id"), c.req.valid("json")),
  ),
);

routes.delete("/cases/:id", async (c) => {
  await deleteOshaCase(c.var.ctx, c.var.tenant.orgId, c.req.param("id"));
  return c.json({ ok: true });
});

routes.put("/years/:year", validate("json", oshaYearSchema), async (c) => {
  const year = parseYear(c.req.param("year"), 0);
  return c.json(await saveOshaYear(c.var.ctx, c.var.tenant.orgId, year, c.req.valid("json")));
});

export default routes;
