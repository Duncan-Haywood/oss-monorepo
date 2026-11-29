// /api/tm-sign/:token — the GC representative's emailed link to sign one T&M ticket
// (services/payapps/tm-sign-requests.ts), no session needed. Mounted before the session middleware.
// - GET shows the ticket's work and quantities (no prices) and where the request stands. It never
//   changes anything: mail scanners and link previews fetch GET links.
// - GET /:token/ticket.pdf downloads the signer's copy once it is signed there (no prices, no notes).
// - POST signs, once. An unknown or malformed link answers 404; a used, expired or withdrawn one
//   says so (409/410) without the ticket.
import { tmRemoteSignSchema } from "@shared/api/schemas";
import { tmTicketEvents } from "@shared/job-history";
import { Hono } from "hono";
import { validate } from "../lib/validate";
import { getProjectRow } from "../services/payapps/bundle";
import { recordJobEvents } from "../services/payapps/job-history";
import { remoteSign, remoteSignedCopy, remoteSignView } from "../services/payapps/tm-sign-requests";
import type { AppEnv } from "../types";

const routes = new Hono<AppEnv>();

const noStore = { "Cache-Control": "no-store" };

routes.get("/:token", async (c) => {
  const view = await remoteSignView(c.var.ctx, c.req.param("token"));
  return c.json(view, 200, noStore);
});

routes.get("/:token/ticket.pdf", async (c) => {
  const { bytes, filename } = await remoteSignedCopy(c.var.ctx, c.req.param("token"));
  return new Response(bytes.slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
      "Referrer-Policy": "no-referrer",
    },
  });
});

routes.post("/:token", validate("json", tmRemoteSignSchema), async (c) => {
  const { ctx } = c.var;
  const { view, request, before, after } = await remoteSign(
    ctx,
    c.req.param("token"),
    c.req.valid("json"),
  );
  const project = await getProjectRow(ctx, request.orgId, request.projectId);
  if (!project.isSample) {
    const events = tmTicketEvents(before, after).map((e) =>
      e.action === "tm_ticket_signed"
        ? { ...e, data: { ...e.data, remote: true, sentTo: request.signerEmail } }
        : e,
    );
    await recordJobEvents(
      ctx,
      events.map((e) => ({
        ...e,
        subjectId: request.ticketId,
        orgId: request.orgId,
        projectId: request.projectId,
        actorUserId: null,
      })),
    );
  }
  return c.json(view, 200, noStore);
});

export default routes;
