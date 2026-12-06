// RFQs, quotes and the costing preview. Mounted under /api/orgs/:orgId behind requireOrg("viewer");
// writes need "estimator".
import {
  copyLineFromSchema,
  createQuoteSchema,
  customerAddressSchema,
  emailFollowUpSchema,
  emailQuoteSchema,
  fileUnitsSchema,
  followUpSettingsSchema,
  invoiceBatchCsvSchema,
  invoiceBatchIifSchema,
  invoiceCsvSchema,
  invoiceIifSchema,
  logFollowUpSchema,
  outcomeSchema,
  quoteLinePatchSchema,
  quoteLineSchema,
  quotePatchSchema,
  rfqCustomerPatchSchema,
  rfqPartPatchSchema,
  rfqTextSchema,
  sendQuoteInvoiceSchema,
  winLossQuerySchema,
} from "@shared/api";
import { computeCost } from "@shared/costing";
import { ROLE_RANK } from "@shared/enums";
import { form2SaveSchema } from "@shared/fai-forms-schema";
import { faiSaveSchema } from "@shared/fai-results-schema";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import { AppError, badRequest } from "../../lib/errors";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { quoteCustomerAddress, saveQuoteCustomerAddress } from "../../services/customer-addresses";
import {
  clearQuoteFileExport,
  quoteInvoiceCsv,
  quoteInvoiceIif,
  quoteQuickBooks,
  sendQuoteInvoice,
} from "../../services/quickbooks";
import {
  invoiceBatchCsv,
  invoiceBatchIif,
  invoiceBatchList,
} from "../../services/quickbooks-batch";
import {
  addLine,
  createQuote,
  deleteLine,
  draftCoverNote,
  getQuote,
  listQuotes,
  parseInputs,
  quotePdf,
  quoteStats,
  recalculate,
  recordOutcome,
  reviseQuote,
  sendQuote,
  updateLine,
  updateQuote,
} from "../../services/quotes";
import { winLoss, winLossCsvExport } from "../../services/quotes/analytics";
import { quoteChanges, quoteRevisions } from "../../services/quotes/changes";
import {
  createCustomerLinkDto,
  listCustomerLinks,
  revokeCustomerLinks,
} from "../../services/quotes/customer-link";
import {
  emailFollowUp,
  emailQuote,
  followUpEmailForm,
  listQuoteEmails,
} from "../../services/quotes/email";
import {
  followUpQueue,
  logFollowUp,
  quoteFollowUpLog,
  setFollowUpDays,
} from "../../services/quotes/follow-ups";
import { copyLineFrom, partHistory, rfqPartHistory } from "../../services/quotes/history";
import { readShipmentQuery, shipmentPdf } from "../../services/quotes/shipment";
import { parseTravelerQuery, travelerPdf } from "../../services/quotes/traveler";
import { loadRateCard } from "../../services/ratecard";
import {
  addFiles,
  addPart,
  characteristicsCsv,
  clearRfqBodyText,
  createRfq,
  createSampleRfq,
  deletePart,
  deleteRfqFile,
  extractRfq,
  getFaiSheet,
  getFile,
  getRfq,
  listRfqs,
  measureFile,
  removeSampleRfq,
  saveFaiSheet,
  setFileUnits,
  type UploadedFile,
  updatePart,
  updateRfq,
} from "../../services/rfq";
import { balloonedDrawing } from "../../services/rfq/balloons";
import { faiFormsCsv, getFaiForms, saveFaiForm2 } from "../../services/rfq/fai-forms";
import type { AppEnv } from "../../types";

const est = requireRole("estimator");

/** Total multipart size cap, checked before the body is parsed (Workers have 128 MB of memory). */
export const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;

const uploadLimit = createMiddleware<AppEnv>(async (c, next) => {
  // Multipart bodies need a Content-Length: a chunked body would be parsed whole before any check.
  const header = c.req.header("Content-Length");
  const isMultipart = (c.req.header("Content-Type") ?? "").startsWith("multipart/");
  if (isMultipart && header === undefined) {
    throw new AppError(411, "length_required", "Uploads need a Content-Length header");
  }
  const len = Number(header ?? "0");
  if (!Number.isFinite(len) || len > MAX_UPLOAD_BYTES) {
    throw new AppError(413, "payload_too_large", "Upload at most 40 MB per request");
  }
  await next();
});

async function filesFrom(form: FormData): Promise<UploadedFile[]> {
  const out: UploadedFile[] = [];
  for (const v of form.getAll("files")) {
    if (typeof v === "string") continue;
    out.push({ name: v.name || "upload", type: v.type, bytes: await v.arrayBuffer() });
  }
  return out;
}

const contentDisposition = (name: string) =>
  `attachment; filename="${name.replace(/[^\w.\- ]/g, "_")}"`;

export const rfqRoutes = new Hono<AppEnv>()
  .get("/", async (c) =>
    c.json({ items: await listRfqs(c.var.ctx, c.var.tenant.orgId, c.req.query("status")) }),
  )
  .post("/", est, uploadLimit, async (c) => {
    const t = c.var.tenant;
    const type = c.req.header("Content-Type") ?? "";
    if (type.startsWith("multipart/form-data")) {
      const form = await c.req.formData();
      const subject = form.get("subject");
      const body = form.get("bodyText");
      const rfq = await createRfq(c.var.ctx, t.orgId, t.userId, {
        subject: typeof subject === "string" ? subject.slice(0, 200) : undefined,
        bodyText: typeof body === "string" ? body.slice(0, 100_000) : "",
        files: await filesFrom(form),
      });
      return c.json(rfq, 201);
    }
    const parsed = rfqTextSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success)
      throw badRequest("Send JSON { subject?, bodyText } or multipart form data");
    const rfq = await createRfq(c.var.ctx, t.orgId, t.userId, { ...parsed.data, files: [] });
    return c.json(rfq, 201);
  })
  .post("/sample", est, async (c) => {
    const t = c.var.tenant;
    return c.json(await createSampleRfq(c.var.ctx, t.orgId, t.userId), 201);
  })
  .get("/:rfqId", async (c) =>
    c.json(await getRfq(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"))),
  )
  .delete("/:rfqId", est, async (c) => {
    await removeSampleRfq(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"));
    return c.json({ ok: true });
  })
  .patch("/:rfqId", est, validate("json", rfqCustomerPatchSchema), async (c) =>
    c.json(
      await updateRfq(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"), c.req.valid("json")),
    ),
  )
  .post("/:rfqId/files", est, uploadLimit, async (c) => {
    const files = await filesFrom(await c.req.formData());
    if (files.length === 0) throw badRequest("No files");
    return c.json(await addFiles(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"), files));
  })
  // A CAD file too large to measure at upload, measured in a request of its own.
  .post("/:rfqId/files/:fileId/measure", est, async (c) =>
    c.json(
      await measureFile(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"), c.req.param("fileId")),
    ),
  )
  // The unit a CAD file that states none was drawn in, chosen by the estimator; measured again in it.
  .post("/:rfqId/files/:fileId/units", est, validate("json", fileUnitsSchema), async (c) =>
    c.json(
      await setFileUnits(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("rfqId"),
        c.req.param("fileId"),
        c.req.valid("json").units,
      ),
    ),
  )
  .get("/:rfqId/files/:fileId/download", async (c) => {
    const { file, body } = await getFile(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("rfqId"),
      c.req.param("fileId"),
    );
    return new Response(body, {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": contentDisposition(file.fileName),
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  // First article: a draft AS9102 Form 3 characteristic list from this drawing's text.
  .get("/:rfqId/files/:fileId/form3.csv", async (c) => {
    const { csv, fileName } = await characteristicsCsv(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("rfqId"),
      c.req.param("fileId"),
    );
    // A BOM so Excel opens the ± and ⌀ signs as UTF-8.
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": contentDisposition(fileName),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  // First article, part 2b: AS9102 Forms 1 and 2 drafted from the RFQ, the shop and the drawing.
  .get("/:rfqId/files/:fileId/forms-1-2.csv", async (c) => {
    const { csv, fileName } = await faiFormsCsv(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("rfqId"),
      c.req.param("fileId"),
    );
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": contentDisposition(fileName),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  .get("/:rfqId/files/:fileId/first-article/forms", async (c) =>
    c.json(
      await getFaiForms(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"), c.req.param("fileId")),
    ),
  )
  .put(
    "/:rfqId/files/:fileId/first-article/forms",
    est,
    validate("json", form2SaveSchema),
    async (c) => {
      const t = c.var.tenant;
      return c.json(
        await saveFaiForm2(
          c.var.ctx,
          t.orgId,
          t.userId,
          c.req.param("rfqId"),
          c.req.param("fileId"),
          c.req.valid("json"),
        ),
      );
    },
  )
  // First article: the drawing with a numbered balloon beside each characteristic in the list.
  .get("/:rfqId/files/:fileId/ballooned.pdf", async (c) => {
    const { pdf, fileName, placed, unplaced, byZone, byClick } = await balloonedDrawing(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("rfqId"),
      c.req.param("fileId"),
    );
    return new Response(pdf as Uint8Array<ArrayBuffer>, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition(fileName),
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "X-Balloons-Placed": String(placed),
        "X-Balloons-Unplaced": unplaced.slice(0, 200).join(","),
        "X-Balloons-By-Zone": byZone.slice(0, 200).join(","),
        "X-Balloons-By-Click": byClick.slice(0, 200).join(","),
      },
    });
  })
  // First article, part 2: the inspection screen for one drawing (results, accept / reject).
  .get("/:rfqId/files/:fileId/first-article", async (c) =>
    c.json(
      await getFaiSheet(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"), c.req.param("fileId")),
    ),
  )
  .put("/:rfqId/files/:fileId/first-article", est, validate("json", faiSaveSchema), async (c) => {
    const t = c.var.tenant;
    return c.json(
      await saveFaiSheet(
        c.var.ctx,
        t.orgId,
        t.userId,
        c.req.param("rfqId"),
        c.req.param("fileId"),
        c.req.valid("json"),
      ),
    );
  })
  // Repeat parts, part 2: each part's earlier quotes, on the review screen before a quote exists.
  .get("/:rfqId/part-history", async (c) =>
    c.json(await rfqPartHistory(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"))),
  )
  .post("/:rfqId/extract", est, async (c) =>
    c.json(await extractRfq(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"))),
  )
  .post("/:rfqId/parts", est, validate("json", rfqPartPatchSchema), async (c) =>
    c.json(
      await addPart(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"), c.req.valid("json")),
      201,
    ),
  )
  .patch("/:rfqId/parts/:partId", est, validate("json", rfqPartPatchSchema), async (c) =>
    c.json(
      await updatePart(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("rfqId"),
        c.req.param("partId"),
        c.req.valid("json"),
      ),
    ),
  )
  // Controlled data (src/shared/controlled-data.ts): remove a file or the email text from an RFQ.
  .delete("/:rfqId/files/:fileId", est, async (c) =>
    c.json(
      await deleteRfqFile(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("rfqId"),
        c.req.param("fileId"),
      ),
    ),
  )
  .delete("/:rfqId/body-text", est, async (c) =>
    c.json(await clearRfqBodyText(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"))),
  )
  .delete("/:rfqId/parts/:partId", est, async (c) =>
    c.json(
      await deletePart(c.var.ctx, c.var.tenant.orgId, c.req.param("rfqId"), c.req.param("partId")),
    ),
  );

export const quoteRoutes = new Hono<AppEnv>()
  .get("/", async (c) =>
    c.json({ items: await listQuotes(c.var.ctx, c.var.tenant.orgId, c.req.query("status")) }),
  )
  .get("/stats", async (c) => c.json(await quoteStats(c.var.ctx, c.var.tenant.orgId)))
  // Quote follow-up: sent quotes due for a follow-up (and the next 7 days), and the shop's setting.
  .get("/follow-ups", async (c) => c.json(await followUpQueue(c.var.ctx, c.var.tenant.orgId)))
  .put(
    "/follow-ups/settings",
    requireRole("admin"),
    validate("json", followUpSettingsSchema),
    async (c) =>
      c.json(
        await setFollowUpDays(c.var.ctx, c.var.tenant.orgId, c.req.valid("json").followUpDays),
      ),
  )
  // Win/loss by customer, material, machine and markup; what each repeat part was won and lost at.
  .get("/analytics", validate("query", winLossQuerySchema), async (c) =>
    c.json(await winLoss(c.var.ctx, c.var.tenant.orgId, c.req.valid("query").window)),
  )
  // The decided quotes behind that report, one CSV row each, for a spreadsheet.
  .get("/analytics.csv", validate("query", winLossQuerySchema), async (c) => {
    const window = c.req.valid("query").window;
    const { csv, truncated } = await winLossCsvExport(c.var.ctx, c.var.tenant.orgId, window);
    const day = c.var.ctx.now().toISOString().slice(0, 10);
    // A BOM so Excel opens accented customer names as UTF-8.
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": contentDisposition(`win-loss-${window}-${day}.csv`),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        ...(truncated ? { "X-Truncated": "true" } : {}),
      },
    });
  })
  // Several won quotes in one QuickBooks import file (services/quickbooks-batch.ts). Any member,
  // like the single-quote files: they hold only what the quote pages show. Each download records
  // which quotes it carried (services/quickbooks-exports.ts).
  .get("/invoice-batch", async (c) => c.json(await invoiceBatchList(c.var.ctx, c.var.tenant.orgId)))
  .post("/quickbooks-batch.csv", validate("json", invoiceBatchCsvSchema), async (c) => {
    const { csv, count } = await invoiceBatchCsv(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.valid("json"),
      c.var.tenant.userId,
    );
    const day = c.var.ctx.now().toISOString().slice(0, 10);
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": contentDisposition(`invoices-${count}-${day}-quickbooks.csv`),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  .post("/quickbooks-batch.iif", validate("json", invoiceBatchIifSchema), async (c) => {
    const { bytes, count } = await invoiceBatchIif(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.valid("json"),
      c.var.tenant.userId,
    );
    const day = c.var.ctx.now().toISOString().slice(0, 10);
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": contentDisposition(
          `invoices-${count}-${day}-quickbooks-desktop.iif`,
        ),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  .post("/", est, validate("json", createQuoteSchema), async (c) => {
    const t = c.var.tenant;
    return c.json(await createQuote(c.var.ctx, t.orgId, t.userId, c.req.valid("json")), 201);
  })
  .get("/:quoteId", async (c) =>
    c.json(await getQuote(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  .patch("/:quoteId", est, validate("json", quotePatchSchema), async (c) =>
    c.json(
      await updateQuote(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"), c.req.valid("json")),
    ),
  )
  .post("/:quoteId/lines", est, validate("json", quoteLineSchema), async (c) =>
    c.json(
      await addLine(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"), c.req.valid("json")),
      201,
    ),
  )
  .patch("/:quoteId/lines/:lineId", est, validate("json", quoteLinePatchSchema), async (c) =>
    c.json(
      await updateLine(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("quoteId"),
        c.req.param("lineId"),
        c.req.valid("json"),
      ),
    ),
  )
  // Repeat parts: earlier quotes of this line's part number, and copying one's cost inputs.
  .get("/:quoteId/lines/:lineId/history", async (c) =>
    c.json(
      await partHistory(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("quoteId"),
        c.req.param("lineId"),
      ),
    ),
  )
  .post("/:quoteId/lines/:lineId/copy-from", est, validate("json", copyLineFromSchema), async (c) =>
    c.json(
      await copyLineFrom(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("quoteId"),
        c.req.param("lineId"),
        c.req.valid("json").sourceLineId,
        c.req.valid("json").cycleTimes,
      ),
    ),
  )
  .delete("/:quoteId/lines/:lineId", est, async (c) =>
    c.json(
      await deleteLine(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("quoteId"),
        c.req.param("lineId"),
      ),
    ),
  )
  .post("/:quoteId/recalculate", est, async (c) =>
    c.json(await recalculate(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  .post("/:quoteId/cover-note", est, async (c) =>
    c.json(await draftCoverNote(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  .post("/:quoteId/send", est, async (c) =>
    c.json(await sendQuote(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  // Email the sent quote (its frozen PDF attached) to the customer; replies go to the estimator.
  .get("/:quoteId/emails", async (c) => {
    const t = c.var.tenant;
    return c.json(await listQuoteEmails(c.var.ctx, t.orgId, t.userId, c.req.param("quoteId")));
  })
  .post("/:quoteId/email", est, validate("json", emailQuoteSchema), async (c) => {
    const t = c.var.tenant;
    return c.json(
      await emailQuote(c.var.ctx, t.orgId, t.userId, c.req.param("quoteId"), c.req.valid("json")),
      201,
    );
  })
  // What changed from the revision this one replaces (or `?from=` another of the same number).
  .get("/:quoteId/changes", async (c) => {
    const from = c.req.query("from");
    return c.json(
      await quoteChanges(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"), from || undefined),
    );
  })
  // Every revision of this quote number, oldest first (for comparing with any earlier one).
  .get("/:quoteId/revisions", async (c) =>
    c.json(await quoteRevisions(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  // Revisions: a new draft "Rev N+1" of a sent, lost or expired quote (the existing one if started).
  .post("/:quoteId/revise", est, async (c) => {
    const t = c.var.tenant;
    return c.json(await reviseQuote(c.var.ctx, t.orgId, t.userId, c.req.param("quoteId")), 201);
  })
  .get("/:quoteId/follow-ups", async (c) =>
    c.json(await quoteFollowUpLog(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  .post("/:quoteId/follow-ups", est, validate("json", logFollowUpSchema), async (c) => {
    const t = c.var.tenant;
    return c.json(
      await logFollowUp(c.var.ctx, t.orgId, t.userId, c.req.param("quoteId"), c.req.valid("json")),
      201,
    );
  })
  // A follow-up email to the customer about the sent quote, logged as a follow-up once it is sent.
  .get("/:quoteId/follow-up-email", async (c) => {
    const t = c.var.tenant;
    return c.json(
      await followUpEmailForm(c.var.ctx, t.orgId, t.userId, c.req.param("quoteId"), {
        canSaveTemplate: ROLE_RANK[t.role] >= ROLE_RANK.admin,
      }),
    );
  })
  .post("/:quoteId/follow-up-email", est, validate("json", emailFollowUpSchema), async (c) => {
    const t = c.var.tenant;
    return c.json(
      await emailFollowUp(
        c.var.ctx,
        t.orgId,
        t.userId,
        c.req.param("quoteId"),
        c.req.valid("json"),
      ),
      201,
    );
  })
  .post("/:quoteId/outcome", est, validate("json", outcomeSchema), async (c) =>
    c.json(
      await recordOutcome(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("quoteId"),
        c.req.valid("json"),
      ),
    ),
  )
  // Job traveler for the floor once a quote is won: `?due=YYYY-MM-DD&qty.<lineId>=N`.
  .get("/:quoteId/traveler.pdf", async (c) => {
    const { bytes, label } = await travelerPdf(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("quoteId"),
      parseTravelerQuery(c.req.query()),
    );
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition(`${label}.pdf`),
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  // The customer's saved bill-to and ship-to (any member reads; estimators save): used on every
  // later quote PDF and packing slip for this customer.
  .get("/:quoteId/customer-address", async (c) =>
    c.json(await quoteCustomerAddress(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  .put("/:quoteId/customer-address", est, validate("json", customerAddressSchema), async (c) =>
    c.json(
      await saveQuoteCustomerAddress(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("quoteId"),
        c.var.tenant.userId,
        c.req.valid("json"),
      ),
    ),
  )
  // Packing slip and certificate of conformance once a quote is won:
  // `?ship=YYYY-MM-DD&qty.<lineId>=N&lot.<lineId>=H123&signer=Name, title&to=line1%0Aline2&coc=0`.
  .get("/:quoteId/shipment.pdf", async (c) => {
    const { bytes, label } = await shipmentPdf(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("quoteId"),
      readShipmentQuery(c.req.query()),
    );
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition(`${label}.pdf`),
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  // QuickBooks Online: what this won quote's invoice would say, or says once sent; and the send.
  .get("/:quoteId/quickbooks", async (c) =>
    c.json(await quoteQuickBooks(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  .post("/:quoteId/quickbooks", est, validate("json", sendQuoteInvoiceSchema), async (c) => {
    const t = c.var.tenant;
    const body = c.req.valid("json");
    return c.json(
      await sendQuoteInvoice(
        c.var.ctx,
        t.orgId,
        c.req.param("quoteId"),
        t.userId,
        body.choices,
        body.customerName,
      ),
    );
  })
  // "Not imported": forget that this quote went into a QuickBooks file (services/quickbooks-exports.ts).
  .delete("/:quoteId/quickbooks-file", async (c) =>
    c.json(await clearQuoteFileExport(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  // The same invoice as a QuickBooks Online import file, for a shop without the connection.
  .post("/:quoteId/quickbooks.csv", validate("json", invoiceCsvSchema), async (c) => {
    const body = c.req.valid("json");
    const { csv, docNumber } = await quoteInvoiceCsv(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("quoteId"),
      body.choices,
      body.dueDays,
      c.var.tenant.userId,
      body.customerName,
      body.shipment,
    );
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": contentDisposition(`invoice-${docNumber}-quickbooks.csv`),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  // The same invoice as a QuickBooks Desktop IIF file (Windows-1252, as Desktop reads it).
  .post("/:quoteId/quickbooks.iif", validate("json", invoiceIifSchema), async (c) => {
    const { bytes, docNumber } = await quoteInvoiceIif(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("quoteId"),
      c.req.valid("json"),
      c.var.tenant.userId,
    );
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": contentDisposition(`invoice-${docNumber}-quickbooks-desktop.iif`),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  })
  // Customer links: the customer accepts (PO, quantities) or declines online (customer-link.ts).
  .get("/:quoteId/customer-links", async (c) =>
    c.json(await listCustomerLinks(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  .post("/:quoteId/customer-links", est, async (c) => {
    const t = c.var.tenant;
    return c.json(
      await createCustomerLinkDto(c.var.ctx, t.orgId, t.userId, c.req.param("quoteId")),
      201,
    );
  })
  .delete("/:quoteId/customer-links", est, async (c) =>
    c.json(await revokeCustomerLinks(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  .get("/:quoteId/pdf", async (c) => {
    const { bytes, label } = await quotePdf(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"));
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition(`${label}.pdf`),
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  });

/** Live preview for the line editor: price inputs against the current rate card without saving. */
export const costingRoutes = new Hono<AppEnv>().post(
  "/preview",
  validate("json", z.object({ inputs: z.unknown() })),
  async (c) => {
    const inputs = parseInputs(c.req.valid("json").inputs);
    const card = await loadRateCard(c.var.ctx, c.var.tenant.orgId);
    return c.json(computeCost(card, inputs));
  },
);
