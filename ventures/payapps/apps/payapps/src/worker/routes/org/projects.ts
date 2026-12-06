// /api/orgs/:orgId/projects — projects, schedule of values and change orders.
import {
  approveChangeOrderSchema,
  bulkSovSchema,
  caFirstFurnishedSchema,
  caNoticeSendSchema,
  changeOrderEmailedSchema,
  changeOrderScheduleSchema,
  changeOrderSchema,
  changeOrderSentSchema,
  dailyReportBackupSchema,
  delayBackupSchema,
  flClaimOfLienPdfSchema,
  flFinalAffidavitPdfSchema,
  flFirstFurnishedSchema,
  flLienRecordedSchema,
  flNoticeDeliveredSchema,
  flNoticeSendSchema,
  flTierSchema,
  millerNoticeDeliveredSchema,
  millerNoticePdfSchema,
  millerNoticeSendSchema,
  noticePdfSchema,
  openingSchema,
  procoreSsovSchema,
  projectSchema,
  sovLineSchema,
  txAffidavitFilingSchema,
  txLienAffidavitFilingSchema,
  txLienAffidavitPdfSchema,
  txNoticeSendSchema,
  txProjectKindSchema,
  txRetainageDatesSchema,
  updateProjectSchema,
  updateSovLineSchema,
} from "@shared/api/schemas";
import type {
  CaNoticeSendDto,
  ChangeOrderDto,
  FlNoticeSendDto,
  MillerNoticeSendDto,
  ProjectDetailDto,
  SovLineDto,
  TxNoticeSendDto,
} from "@shared/api/types";
import { ATTACHMENT_CATEGORIES, type AttachmentCategory } from "@shared/attachments";
import {
  certifiedPayrollFileName,
  certifiedPayrollSchema,
  computeCertifiedPayroll,
  hasErrors,
} from "@shared/certified-payroll";
import { changeOrderFileName } from "@shared/change-order-request";
import {
  changedKeys,
  type JobEventAction,
  type JobEventData,
  rfiEvents,
} from "@shared/job-history";
import { rfiLabel } from "@shared/rfi";
import {
  computeSwornStatement,
  swornDraftSchema,
  swornHasErrors,
  swornStatementFileName,
  swornStatementSchema,
} from "@shared/sworn-statement";
import { Hono } from "hono";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { certifiedPayrollPdf } from "../../services/export/certified-payroll-pdf";
import { changeOrderPdf } from "../../services/export/change-order-pdf";
import { dailyReportFileName, dailyReportPdf } from "../../services/export/daily-report-export";
import { delayLogFileName, delayLogPdf } from "../../services/export/delay-log-export";
import { swornStatementPdf } from "../../services/export/sworn-statement-pdf";
import { noticePdf } from "../../services/export/waiver-pdf";
import {
  MAX_UPLOAD_REQUEST_BYTES,
  projectPrefix,
  purgeFiles,
} from "../../services/payapps/attachments";
import { getProjectRow, loadBundle, projectDetailDto } from "../../services/payapps/bundle";
import {
  addChangeOrderAttachment,
  changeOrderPrefix,
  deleteChangeOrderAttachment,
  getChangeOrderAttachmentFile,
  listChangeOrderAttachments,
} from "../../services/payapps/change-order-attachments";
import {
  approveChangeOrder,
  createChangeOrder,
  deleteChangeOrder,
  recordChangeOrderEmailed,
  rejectChangeOrder,
  setChangeOrderSchedule,
  setChangeOrderSubmitted,
} from "../../services/payapps/change-orders";
import { loadDailyReportDocument } from "../../services/payapps/daily-reports";
import { loadChangeOrderRequest } from "../../services/payapps/documents";
import {
  flClaimOfLienDraft,
  renderFlClaimOfLien,
  setFlLienRecorded,
} from "../../services/payapps/fl-claim-of-lien";
import {
  flFinalAffidavitDraft,
  renderFlFinalAffidavit,
} from "../../services/payapps/fl-final-affidavit";
import {
  addFlNoticeFile,
  deleteFlNoticeFile,
  getFlNoticeFile,
  listFlNoticeFiles,
} from "../../services/payapps/fl-notice-files";
import {
  deleteFlNoticeSend,
  recordFlNoticeSend,
  setFlFirstFurnished,
  setFlNoticeDelivered,
  setFlTier,
} from "../../services/payapps/fl-notices";
import { jobHistoryCsv, listJobEvents, recordJobEvents } from "../../services/payapps/job-history";
import {
  deleteMillerNoticeSend,
  millerNoticeOverview,
  recordMillerNoticeSend,
  renderMillerNotice,
  setMillerNoticeDelivered,
} from "../../services/payapps/miller-notice";
import {
  addMillerNoticeFile,
  deleteMillerNoticeFile,
  getMillerNoticeFile,
  listMillerNoticeFiles,
} from "../../services/payapps/miller-notice-files";
import {
  addNoticeFile,
  deleteNoticeFile,
  getNoticeFile,
  listNoticeFiles,
} from "../../services/payapps/notice-files";
import {
  caProofDocument,
  deleteCaNoticeSend,
  noticeOverview,
  recordCaNoticeSend,
  renderProjectNotice,
  setCaFirstFurnished,
} from "../../services/payapps/notices";
import {
  buildChangeOrderPacket,
  buildDailyReportPacket,
  packetResponse,
} from "../../services/payapps/packet";
import {
  addSovLines,
  createProject,
  deleteProject,
  deleteSovLine,
  listProjects,
  setOpening,
  setProcoreSsov,
  updateProject,
  updateSovLine,
} from "../../services/payapps/projects";
import { getRfi, updateRfi } from "../../services/payapps/rfis";
import { createSampleProject } from "../../services/payapps/sample";
import { loadDelayLogDocument } from "../../services/payapps/schedule-delays";
import {
  deleteSwornCopy,
  getSwornCopy,
  keepSwornCopy,
  listSwornCopies,
} from "../../services/payapps/sworn-copies";
import {
  clearSwornDraft,
  getSwornDraft,
  saveSwornDraft,
} from "../../services/payapps/sworn-drafts";
import { certifiedPayrollHours } from "../../services/payapps/timesheets";
import {
  renderTxLienAffidavit,
  txLienAffidavitDraft,
} from "../../services/payapps/tx-lien-affidavit";
import {
  addTxNoticeFile,
  deleteTxNoticeFile,
  getTxNoticeFile,
  listTxNoticeFiles,
} from "../../services/payapps/tx-notice-files";
import {
  deleteTxNoticeSend,
  recordTxNoticeSend,
  setTxAffidavitFiling,
  setTxLienAffidavitFiling,
  setTxProjectKind,
  setTxRetainageDates,
} from "../../services/payapps/tx-notices";
import { jobSubCertificatePurge } from "../../services/sub-certificate-files";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();
const editor = requireRole("editor");

routes.get("/", async (c) => c.json({ items: await listProjects(c.var.ctx, c.var.tenant.orgId) }));

routes.post("/", editor, validate("json", projectSchema), async (c) => {
  const created = await createProject(c.var.ctx, c.var.tenant, c.req.valid("json"));
  const p = await detail(c, created.id);
  await log(c, p, [{ action: "job_created", data: { amountCents: p.originalContractSumCents } }]);
  return c.json(created, 201);
});

// The one-click sample job (one per company; returns the existing one with 200).
routes.post("/sample", editor, async (c) => {
  const { project, created } = await createSampleProject(c.var.ctx, c.var.tenant);
  return c.json(project, created ? 201 : 200);
});

const detail = async (c: { var: AppEnv["Variables"] }, projectId: string) =>
  projectDetailDto(await loadBundle(c.var.ctx, c.var.tenant.orgId, projectId));

routes.get("/:projectId", async (c) => c.json(await detail(c, c.req.param("projectId"))));

// Job history: the job's terms, schedule of values, opening balance and change orders (any member).
// The sample job writes none: nobody did those things.
type Event = { action: JobEventAction; subjectId?: string | null; data?: JobEventData };
const log = (
  c: { var: AppEnv["Variables"] },
  p: Pick<ProjectDetailDto, "id" | "isSample">,
  events: Event[],
) =>
  p.isSample
    ? Promise.resolve()
    : recordJobEvents(
        c.var.ctx,
        events.map((e) => ({
          ...e,
          orgId: c.var.tenant.orgId,
          projectId: p.id,
          actorUserId: c.var.tenant.userId,
        })),
      );
const coData = (co: ChangeOrderDto): JobEventData => ({
  changeOrderNumber: co.number,
  amountCents: co.totalCents,
});
const lineData = (l: Pick<SovLineDto, "itemNumber" | "description">): JobEventData => ({
  itemNumber: l.itemNumber,
  description: l.description,
});
const findCo = (p: ProjectDetailDto, coId: string) => p.changeOrders.find((co) => co.id === coId);

routes.get("/:projectId/history", async (c) => {
  const p = await detail(c, c.req.param("projectId")); // 404 for a job not in this company
  return c.json({ items: await listJobEvents(c.var.ctx, c.var.tenant.orgId, p.id) });
});

routes.get("/:projectId/history.csv", async (c) => {
  const p = await detail(c, c.req.param("projectId"));
  const events = await listJobEvents(c.var.ctx, c.var.tenant.orgId, p.id);
  return new Response(jobHistoryCsv(events), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="job-history.csv"',
      "Cache-Control": "no-store",
    },
  });
});

routes.patch("/:projectId", editor, validate("json", updateProjectSchema), async (c) => {
  const projectId = c.req.param("projectId");
  const patch = c.req.valid("json");
  const before = await detail(c, projectId);
  await updateProject(c.var.ctx, c.var.tenant.orgId, projectId, patch);
  const after = await detail(c, projectId);
  const fields = changedKeys(before, patch);
  if (fields.length) {
    const sum = fields.includes("originalContractSumCents")
      ? {
          beforeCents: before.originalContractSumCents,
          amountCents: after.originalContractSumCents,
        }
      : {};
    await log(c, after, [{ action: "job_details_changed", data: { fields, ...sum } }]);
  }
  return c.json(after);
});

// Where the job's lines sit under the GC's Procore SOV positions, saved from the SSOV filler and read
// by each pay application's Procore invoice sheet (editors save; anyone sees the sheet).
routes.put("/:projectId/procore-ssov", editor, validate("json", procoreSsovSchema), async (c) => {
  const projectId = c.req.param("projectId");
  await setProcoreSsov(c.var.ctx, c.var.tenant.orgId, projectId, c.req.valid("json"));
  const after = await detail(c, projectId);
  await log(c, after, [{ action: "job_details_changed", data: { fields: ["procoreSsov"] } }]);
  return c.json(after);
});

routes.delete("/:projectId/procore-ssov", editor, async (c) => {
  const projectId = c.req.param("projectId");
  const before = await detail(c, projectId);
  if (before.procoreSsov === null) return c.json(before);
  await setProcoreSsov(c.var.ctx, c.var.tenant.orgId, projectId, null);
  const after = await detail(c, projectId);
  await log(c, after, [{ action: "job_details_changed", data: { fields: ["procoreSsov"] } }]);
  return c.json(after);
});

routes.delete("/:projectId", requireRole("admin"), async (c) => {
  const orgId = c.var.tenant.orgId;
  const projectId = c.req.param("projectId");
  const purgeSubCertificates = await jobSubCertificatePurge(c.var.ctx, orgId, projectId);
  await deleteProject(c.var.ctx, orgId, projectId);
  await purgeFiles(c.var.ctx, projectPrefix(orgId, projectId));
  await purgeSubCertificates();
  return c.json({ ok: true });
});

// Schedule of values.
routes.post("/:projectId/sov-lines", editor, validate("json", sovLineSchema), async (c) => {
  const projectId = c.req.param("projectId");
  const input = c.req.valid("json");
  const [id] = await addSovLines(c.var.ctx, c.var.tenant.orgId, projectId, [input]);
  const p = await detail(c, projectId);
  await log(c, p, [
    {
      action: "sov_lines_added",
      subjectId: id,
      data: { count: 1, amountCents: input.originalCents, ...lineData(input) },
    },
  ]);
  return c.json(p, 201);
});

routes.post("/:projectId/sov-lines/bulk", editor, validate("json", bulkSovSchema), async (c) => {
  const projectId = c.req.param("projectId");
  const { lines } = c.req.valid("json");
  const ids = await addSovLines(c.var.ctx, c.var.tenant.orgId, projectId, lines);
  const p = await detail(c, projectId);
  const amountCents = lines.reduce((sum, l) => sum + l.originalCents, 0);
  const one = lines.length === 1 && lines[0] ? lineData(lines[0]) : {};
  await log(c, p, [
    {
      action: "sov_lines_added",
      subjectId: lines.length === 1 ? ids[0] : null,
      data: { count: lines.length, amountCents, ...one },
    },
  ]);
  return c.json(p, 201);
});

routes.patch(
  "/:projectId/sov-lines/:lineId",
  editor,
  validate("json", updateSovLineSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const lineId = c.req.param("lineId");
    const { orgId } = c.var.tenant;
    const patch = c.req.valid("json");
    const before = (await detail(c, projectId)).sovLines.find((l) => l.id === lineId);
    await updateSovLine(c.var.ctx, orgId, projectId, lineId, patch);
    const p = await detail(c, projectId);
    const after = p.sovLines.find((l) => l.id === lineId);
    // Reordering alone is not recorded.
    const fields = before ? changedKeys(before, patch, ["sortOrder"]) : [];
    if (before && after && fields.length) {
      await log(c, p, [
        {
          action: "sov_line_changed",
          subjectId: lineId,
          data: {
            ...lineData(after),
            fields,
            ...(fields.includes("originalCents")
              ? { beforeCents: before.originalCents, amountCents: after.originalCents }
              : {}),
            ...(fields.includes("retainagePctBps")
              ? { beforeRateBps: before.retainagePctBps, rateBps: after.retainagePctBps }
              : {}),
          },
        },
      ]);
    }
    return c.json(p);
  },
);

routes.delete("/:projectId/sov-lines/:lineId", editor, async (c) => {
  const projectId = c.req.param("projectId");
  const lineId = c.req.param("lineId");
  const before = (await detail(c, projectId)).sovLines.find((l) => l.id === lineId);
  await deleteSovLine(c.var.ctx, c.var.tenant.orgId, projectId, lineId);
  const p = await detail(c, projectId);
  if (before) {
    await log(c, p, [
      {
        action: "sov_line_deleted",
        subjectId: lineId,
        data: { ...lineData(before), amountCents: before.originalCents },
      },
    ]);
  }
  return c.json(p);
});

// Mid-job start: the last application made before the job moved here.
routes.put("/:projectId/opening", editor, validate("json", openingSchema), async (c) => {
  const projectId = c.req.param("projectId");
  const input = c.req.valid("json");
  await setOpening(c.var.ctx, c.var.tenant.orgId, projectId, input);
  const p = await detail(c, projectId);
  await log(c, p, [
    {
      action: "opening_set",
      data: {
        appNumber: input.appNumber,
        date: input.periodTo,
        amountCents: input.previousCertificatesCents,
      },
    },
  ]);
  return c.json(p);
});

routes.delete("/:projectId/opening", editor, async (c) => {
  const projectId = c.req.param("projectId");
  const had = (await detail(c, projectId)).opening !== null;
  await setOpening(c.var.ctx, c.var.tenant.orgId, projectId, null);
  const p = await detail(c, projectId);
  if (had) await log(c, p, [{ action: "opening_cleared" }]);
  return c.json(p);
});

// Change orders.
routes.post("/:projectId/change-orders", editor, validate("json", changeOrderSchema), async (c) => {
  const projectId = c.req.param("projectId");
  const { rfiId, ...input } = c.req.valid("json");
  const { ctx, tenant } = c.var;
  // Started from an answered RFI: checked before the change order exists, so a refused link
  // leaves nothing behind (getRfi is a 404 for an RFI on another job or company).
  const rfiBefore = rfiId ? await getRfi(ctx, tenant.orgId, projectId, rfiId) : null;
  if (rfiBefore?.changeOrderId) {
    throw conflict(
      `${rfiLabel(rfiBefore.number)} is already priced by change order ${rfiBefore.changeOrderNumber ?? ""}`.trim(),
    );
  }
  if (rfiBefore && !rfiBefore.answeredOn) {
    throw badRequest(`${rfiLabel(rfiBefore.number)} has no answer yet`);
  }
  const coId = await createChangeOrder(ctx, tenant.orgId, projectId, input);
  const rfiAfter = rfiBefore
    ? await updateRfi(ctx, tenant.orgId, projectId, rfiBefore.id, { changeOrderId: coId })
    : null;
  const p = await detail(c, projectId);
  const co = findCo(p, coId);
  if (co) {
    await log(c, p, [
      {
        action: "change_order_created",
        subjectId: coId,
        data: {
          ...coData(co),
          description: co.description,
          ...(co.submittedOn ? { date: co.submittedOn } : {}),
          ...(co.scheduleDays !== null ? { scheduleDays: co.scheduleDays } : {}),
        },
      },
    ]);
  }
  // After the change order's own row, so the history reads in the order it happened.
  if (rfiBefore && rfiAfter) {
    await log(
      c,
      p,
      rfiEvents(rfiBefore, rfiAfter).map((e) => ({ ...e, subjectId: rfiBefore.id })),
    );
  }
  return c.json(p, 201);
});

routes.post(
  "/:projectId/change-orders/:coId/approve",
  editor,
  validate("json", approveChangeOrderSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const coId = c.req.param("coId");
    const { approvedOn } = c.req.valid("json");
    await approveChangeOrder(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      coId,
      approvedOn,
      c.var.tenant.userId,
    );
    const p = await detail(c, projectId);
    const co = findCo(p, coId);
    if (co) {
      await log(c, p, [
        {
          action: "change_order_approved",
          subjectId: coId,
          data: { ...coData(co), date: approvedOn },
        },
      ]);
    }
    return c.json(p);
  },
);

routes.put(
  "/:projectId/change-orders/:coId/sent",
  editor,
  validate("json", changeOrderSentSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const coId = c.req.param("coId");
    const { submittedOn } = c.req.valid("json");
    const before = findCo(await detail(c, projectId), coId);
    await setChangeOrderSubmitted(c.var.ctx, c.var.tenant.orgId, projectId, coId, submittedOn);
    const p = await detail(c, projectId);
    const co = findCo(p, coId);
    if (co && before?.submittedOn !== co.submittedOn) {
      await log(c, p, [
        {
          action: "change_order_sent_changed",
          subjectId: coId,
          data: { ...coData(co), date: co.submittedOn },
        },
      ]);
    }
    return c.json(p);
  },
);

// An email draft about a pending change order was copied or opened ("last chased" on its row and a
// row in its history). Editors only, like the other change order actions; PayApps sends nothing, so
// this records the contractor's own step, never that the GC received anything.
routes.post(
  "/:projectId/change-orders/:coId/emailed",
  editor,
  validate("json", changeOrderEmailedSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const coId = c.req.param("coId");
    const { kind } = c.req.valid("json");
    const date = await recordChangeOrderEmailed(c.var.ctx, c.var.tenant.orgId, projectId, coId);
    const p = await detail(c, projectId);
    const co = findCo(p, coId);
    // No repeat row for the same draft kind on the same day: "Copy" then "Open in my email" is one
    // chase, and a dispute file listing it twice reads as two emails that were never sent.
    const latest = co
      ? (await listJobEvents(c.var.ctx, c.var.tenant.orgId, projectId, coId)).find(
          (e) => e.action === "change_order_emailed",
        )
      : undefined;
    const repeat = latest?.data.date === date && latest?.data.emailKind === kind;
    if (co && !repeat) {
      await log(c, p, [
        {
          action: "change_order_emailed",
          subjectId: coId,
          data: { ...coData(co), date, emailKind: kind },
        },
      ]);
    }
    return c.json(p);
  },
);

// Preliminary notices of right to lien for the job (Crew and up to print; nothing is saved).
routes.get("/:projectId/notices", async (c) =>
  c.json(
    await noticeOverview(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("projectId"),
      c.req.query("state") || undefined,
    ),
  ),
);

routes.post("/:projectId/notices/notice.pdf", validate("json", noticePdfSchema), async (c) => {
  const { document, sample, state } = await renderProjectNotice(
    c.var.ctx,
    c.var.tenant.orgId,
    c.req.param("projectId"),
    c.req.valid("json"),
  );
  return new Response(noticePdf(document, { sample }).slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="preliminary-notice-${state}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
});

// The Miller Act 90-day notice drafted from a federal job (Crew and up to print; nothing is saved).
routes.get("/:projectId/notices/miller", async (c) =>
  c.json(await millerNoticeOverview(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId"))),
);

routes.post(
  "/:projectId/notices/miller.pdf",
  validate("json", millerNoticePdfSchema),
  async (c) => {
    const { document, sample } = await renderMillerNotice(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("projectId"),
      c.req.valid("json"),
    );
    return new Response(noticePdf(document, { sample }).slice().buffer, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="miller-act-notice.pdf"',
        "Cache-Control": "no-store",
      },
    });
  },
);

// Miller Act 90-day notices sent to the prime: each recorded with how it went, and its delivery
// date once the receipt is back (Crew and up; editors record).
const millerNoticeData = (s: {
  method: MillerNoticeSendDto["method"];
  sentOn: string;
  deliveredOn: string | null;
  tracking: string | null;
  amountClaimedCents: number | null;
}): JobEventData => ({
  millerMethod: s.method,
  date: s.sentOn,
  deliveredOn: s.deliveredOn,
  tracking: s.tracking,
  ...(s.amountClaimedCents !== null ? { amountCents: s.amountClaimedCents } : {}),
});

routes.post(
  "/:projectId/notices/miller/sends",
  editor,
  validate("json", millerNoticeSendSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const { send, isSample } = await recordMillerNoticeSend(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.var.tenant.userId,
      c.req.valid("json"),
    );
    await log(c, { id: projectId, isSample }, [
      { action: "miller_notice_recorded", subjectId: send.id, data: millerNoticeData(send) },
    ]);
    return c.json(send, 201);
  },
);

routes.patch(
  "/:projectId/notices/miller/sends/:sendId",
  editor,
  validate("json", millerNoticeDeliveredSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const { send, isSample, changed } = await setMillerNoticeDelivered(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.req.param("sendId"),
      c.req.valid("json").deliveredOn,
    );
    if (changed) {
      await log(c, { id: projectId, isSample }, [
        {
          action: "miller_notice_delivered_set",
          subjectId: send.id,
          data: millerNoticeData(send),
        },
      ]);
    }
    return c.json(send);
  },
);

routes.delete("/:projectId/notices/miller/sends/:sendId", editor, async (c) => {
  const projectId = c.req.param("projectId");
  const { send, isSample } = await deleteMillerNoticeSend(
    c.var.ctx,
    c.var.tenant.orgId,
    projectId,
    c.req.param("sendId"),
  );
  await log(c, { id: projectId, isSample }, [
    { action: "miller_notice_deleted", subjectId: send.id, data: millerNoticeData(send) },
  ]);
  return c.json({ ok: true });
});

// Files kept with a Miller notice sent: the mailing receipt, the return receipt or carrier's
// delivery record, the process server's proof (Crew and up to add or remove; any member lists and
// downloads). The helpers they share with the California notice files are further down.
routes.get("/:projectId/notices/miller/sends/:sendId/attachments", async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  return c.json(await listMillerNoticeFiles(c.var.ctx, orgId, projectId, sendId));
});

routes.post("/:projectId/notices/miller/sends/:sendId/attachments", editor, async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  const added = await addMillerNoticeFile(
    c.var.ctx,
    orgId,
    projectId,
    sendId,
    await noticeUpload(c),
    c.var.tenant.userId,
  );
  const p = await detail(c, projectId);
  await log(c, p, [
    {
      action: "miller_notice_file_added",
      subjectId: sendId,
      data: { date: added.sentOn, fileName: added.file.fileName },
    },
  ]);
  return c.json(added.file, 201);
});

routes.get("/:projectId/notices/miller/sends/:sendId/attachments/:attachmentId", async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  const id = c.req.param("attachmentId");
  const { row, body } = await getMillerNoticeFile(c.var.ctx, orgId, projectId, sendId, id);
  return noticeFileResponse(row, body);
});

routes.delete(
  "/:projectId/notices/miller/sends/:sendId/attachments/:attachmentId",
  editor,
  async (c) => {
    const { orgId, projectId, sendId } = noticeIds(c);
    const { row, sentOn } = await deleteMillerNoticeFile(
      c.var.ctx,
      orgId,
      projectId,
      sendId,
      c.req.param("attachmentId"),
    );
    const p = await detail(c, projectId);
    await log(c, p, [
      {
        action: "miller_notice_file_deleted",
        subjectId: sendId,
        data: { date: sentOn, fileName: row.fileName },
      },
    ]);
    return c.json({ ok: true });
  },
);

// California preliminary notices given: the first-furnished date, each notice recorded as given,
// and its § 8118 proof of notice declaration (Crew and up; editors record, anyone prints).
routes.put(
  "/:projectId/notices/ca/first-furnished",
  editor,
  validate("json", caFirstFurnishedSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const r = await setCaFirstFurnished(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.req.valid("json").firstFurnishedOn,
    );
    if (r.changed) {
      await log(c, { id: projectId, isSample: r.isSample }, [
        { action: "ca_first_furnished_set", data: { date: r.firstFurnishedOn } },
      ]);
    }
    return c.json({ firstFurnishedOn: r.firstFurnishedOn });
  },
);

const noticeData = (s: {
  recipient: CaNoticeSendDto["recipient"];
  method: CaNoticeSendDto["method"];
  givenOn: string;
  tracking: string | null;
}): JobEventData => ({
  recipient: s.recipient,
  method: s.method,
  date: s.givenOn,
  tracking: s.tracking,
});

routes.post(
  "/:projectId/notices/ca/sends",
  editor,
  validate("json", caNoticeSendSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const { send, isSample } = await recordCaNoticeSend(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.var.tenant.userId,
      c.req.valid("json"),
    );
    await log(c, { id: projectId, isSample }, [
      { action: "ca_notice_recorded", subjectId: send.id, data: noticeData(send) },
    ]);
    return c.json(send, 201);
  },
);

routes.delete("/:projectId/notices/ca/sends/:sendId", editor, async (c) => {
  const projectId = c.req.param("projectId");
  const { send, isSample } = await deleteCaNoticeSend(
    c.var.ctx,
    c.var.tenant.orgId,
    projectId,
    c.req.param("sendId"),
  );
  await log(c, { id: projectId, isSample }, [
    { action: "ca_notice_deleted", subjectId: send.id, data: noticeData(send) },
  ]);
  return c.json({ ok: true });
});

// Florida Notices to Owner served: the first-furnished date, each notice or copy recorded as
// served, and its delivery date once the evidence is back (Crew and up; editors record).
routes.put(
  "/:projectId/notices/fl/first-furnished",
  editor,
  validate("json", flFirstFurnishedSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const r = await setFlFirstFurnished(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.req.valid("json").firstFurnishedOn,
    );
    if (r.changed) {
      await log(c, { id: projectId, isSample: r.isSample }, [
        { action: "fl_first_furnished_set", data: { date: r.firstFurnishedOn } },
      ]);
    }
    return c.json({ firstFurnishedOn: r.firstFurnishedOn });
  },
);

routes.put("/:projectId/notices/fl/tier", editor, validate("json", flTierSchema), async (c) => {
  const projectId = c.req.param("projectId");
  const r = await setFlTier(c.var.ctx, c.var.tenant.orgId, projectId, c.req.valid("json").tier);
  if (r.changed) {
    await log(c, { id: projectId, isSample: r.isSample }, [
      { action: "fl_tier_set", data: { flTier: r.tier } },
    ]);
  }
  return c.json({ tier: r.tier });
});

const flNoticeData = (s: {
  recipient: FlNoticeSendDto["recipient"];
  method: FlNoticeSendDto["method"];
  sentOn: string;
  deliveredOn: string | null;
  returnedAs: FlNoticeSendDto["returnedAs"];
  tracking: string | null;
}): JobEventData => ({
  flRecipient: s.recipient,
  flMethod: s.method,
  date: s.sentOn,
  deliveredOn: s.deliveredOn,
  flReturnedAs: s.returnedAs,
  tracking: s.tracking,
});

routes.post(
  "/:projectId/notices/fl/sends",
  editor,
  validate("json", flNoticeSendSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const { send, isSample } = await recordFlNoticeSend(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.var.tenant.userId,
      c.req.valid("json"),
    );
    await log(c, { id: projectId, isSample }, [
      { action: "fl_notice_recorded", subjectId: send.id, data: flNoticeData(send) },
    ]);
    return c.json(send, 201);
  },
);

routes.patch(
  "/:projectId/notices/fl/sends/:sendId",
  editor,
  validate("json", flNoticeDeliveredSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const { send, isSample, deliveredChanged, returnedChanged } = await setFlNoticeDelivered(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.req.param("sendId"),
      c.req.valid("json"),
    );
    const events = [
      ...(deliveredChanged ? (["fl_notice_delivered_set"] as const) : []),
      ...(returnedChanged ? (["fl_notice_returned_set"] as const) : []),
    ].map((action) => ({ action, subjectId: send.id, data: flNoticeData(send) }));
    if (events.length) await log(c, { id: projectId, isSample }, events);
    return c.json(send);
  },
);

routes.delete("/:projectId/notices/fl/sends/:sendId", editor, async (c) => {
  const projectId = c.req.param("projectId");
  const { send, isSample } = await deleteFlNoticeSend(
    c.var.ctx,
    c.var.tenant.orgId,
    projectId,
    c.req.param("sendId"),
  );
  await log(c, { id: projectId, isSample }, [
    { action: "fl_notice_deleted", subjectId: send.id, data: flNoticeData(send) },
  ]);
  return c.json({ ok: true });
});

// Files kept with a Florida Notice to Owner served: the mail log or USPS tracking records
// (§ 713.18(2)(c)), the evidence of delivery, a returned envelope (§ 713.18(3)) (Crew and up to add
// or remove; any member lists and downloads). Helpers shared with the other notice files are further
// down.
routes.get("/:projectId/notices/fl/sends/:sendId/attachments", async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  return c.json(await listFlNoticeFiles(c.var.ctx, orgId, projectId, sendId));
});

routes.post("/:projectId/notices/fl/sends/:sendId/attachments", editor, async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  const added = await addFlNoticeFile(
    c.var.ctx,
    orgId,
    projectId,
    sendId,
    await noticeUpload(c),
    c.var.tenant.userId,
  );
  const p = await detail(c, projectId);
  await log(c, p, [
    {
      action: "fl_notice_file_added",
      subjectId: sendId,
      data: { ...flNoticeData(added.send), fileName: added.file.fileName },
    },
  ]);
  return c.json(added.file, 201);
});

routes.get("/:projectId/notices/fl/sends/:sendId/attachments/:attachmentId", async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  const id = c.req.param("attachmentId");
  const { row, body } = await getFlNoticeFile(c.var.ctx, orgId, projectId, sendId, id);
  return noticeFileResponse(row, body);
});

routes.delete(
  "/:projectId/notices/fl/sends/:sendId/attachments/:attachmentId",
  editor,
  async (c) => {
    const { orgId, projectId, sendId } = noticeIds(c);
    const { row, send } = await deleteFlNoticeFile(
      c.var.ctx,
      orgId,
      projectId,
      sendId,
      c.req.param("attachmentId"),
    );
    const p = await detail(c, projectId);
    await log(c, p, [
      {
        action: "fl_notice_file_deleted",
        subjectId: sendId,
        data: { ...flNoticeData(send), fileName: row.fileName },
      },
    ]);
    return c.json({ ok: true });
  },
);

// Texas notices of claim sent: residential or not (it turns on the reminder) and each notice
// recorded per recipient and month (Crew and up; editors record).
routes.put(
  "/:projectId/notices/tx/project-kind",
  editor,
  validate("json", txProjectKindSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const r = await setTxProjectKind(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.req.valid("json").projectKind,
    );
    if (r.changed) {
      await log(c, { id: projectId, isSample: r.isSample }, [
        { action: "tx_project_kind_set", data: { txProjectKind: r.projectKind } },
      ]);
    }
    return c.json({ projectKind: r.projectKind });
  },
);

routes.put(
  "/:projectId/notices/tx/retainage-dates",
  editor,
  validate("json", txRetainageDatesSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const r = await setTxRetainageDates(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.req.valid("json"),
    );
    if (r.changed) {
      await log(c, { id: projectId, isSample: r.isSample }, [
        {
          action: "tx_retainage_dates_set",
          data: {
            txContractEndedOn: r.txContractEndedOn,
            txOriginalEndedOn: r.txOriginalEndedOn,
            txOriginalEndedHow: r.txOriginalEndedHow,
          },
        },
      ]);
    }
    return c.json({
      contractEndedOn: r.txContractEndedOn,
      originalEndedOn: r.txOriginalEndedOn,
      originalEndedHow: r.txOriginalEndedHow,
    });
  },
);

routes.put(
  "/:projectId/notices/tx/affidavit-filing",
  editor,
  validate("json", txAffidavitFilingSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const r = await setTxAffidavitFiling(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.req.valid("json"),
    );
    if (r.changed) {
      await log(c, { id: projectId, isSample: r.isSample }, [
        {
          action: "tx_affidavit_filing_set",
          data: { date: r.txAffidavitFiledOn, txAffidavitRecording: r.txAffidavitRecording },
        },
      ]);
    }
    return c.json({ filedOn: r.txAffidavitFiledOn, recording: r.txAffidavitRecording });
  },
);

routes.put(
  "/:projectId/notices/tx/lien-affidavit-filing",
  editor,
  validate("json", txLienAffidavitFilingSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const r = await setTxLienAffidavitFiling(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.req.valid("json"),
    );
    if (r.changed) {
      await log(c, { id: projectId, isSample: r.isSample }, [
        {
          action: "tx_lien_affidavit_filing_set",
          data: {
            date: r.txLienAffidavitFiledOn,
            txAffidavitRecording: r.txLienAffidavitRecording,
          },
        },
      ]);
    }
    return c.json({ filedOn: r.txLienAffidavitFiledOn, recording: r.txLienAffidavitRecording });
  },
);

// The Texas lien affidavit (§ 53.054) drafted from the job (Crew and up to print; nothing is saved).
// `?kind=retainage` drafts the affidavit claiming unpaid retainage (§ 53.052(d)) instead.
routes.get("/:projectId/notices/tx/lien-affidavit", async (c) =>
  c.json(
    await txLienAffidavitDraft(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId"), {
      retainage: c.req.query("kind") === "retainage",
    }),
  ),
);

routes.post(
  "/:projectId/notices/tx/lien-affidavit.pdf",
  validate("json", txLienAffidavitPdfSchema),
  async (c) => {
    const body = c.req.valid("json");
    const { document, sample } = await renderTxLienAffidavit(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("projectId"),
      body,
    );
    const file = body.retainage ? "texas-retainage-lien-affidavit.pdf" : "texas-lien-affidavit.pdf";
    return new Response(noticePdf(document, { sample }).slice().buffer, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${file}"`,
        "Cache-Control": "no-store",
      },
    });
  },
);

// Florida's Claim of Lien (§ 713.08) drafted from the job (Crew and up to print; nothing is saved).
routes.get("/:projectId/notices/fl/claim-of-lien", async (c) =>
  c.json(await flClaimOfLienDraft(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId"))),
);

// The claim as the clerk recorded it and the day it was served on the owner (editors, Crew and up).
routes.put(
  "/:projectId/notices/fl/claim-of-lien/recorded",
  editor,
  validate("json", flLienRecordedSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const r = await setFlLienRecorded(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.req.valid("json"),
    );
    if (r.changed) {
      await log(c, { id: projectId, isSample: r.isSample }, [
        {
          action: "fl_lien_recorded_set",
          data: {
            date: r.recorded?.recordedOn ?? null,
            tracking: r.recorded?.recording ?? null,
            deliveredOn: r.recorded?.servedOn ?? null,
          },
        },
      ]);
    }
    return c.json({ recorded: r.recorded });
  },
);

routes.post(
  "/:projectId/notices/fl/claim-of-lien.pdf",
  validate("json", flClaimOfLienPdfSchema),
  async (c) => {
    const { document, sample } = await renderFlClaimOfLien(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("projectId"),
      c.req.valid("json"),
    );
    return new Response(noticePdf(document, { sample }).slice().buffer, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="florida-claim-of-lien.pdf"',
        "Cache-Control": "no-store",
      },
    });
  },
);

// Florida's contractor's final payment affidavit (§ 713.06(3)(d)1) drafted from the job (Crew and up
// to print; nothing is saved).
routes.get("/:projectId/notices/fl/final-affidavit", async (c) =>
  c.json(await flFinalAffidavitDraft(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId"))),
);

routes.post(
  "/:projectId/notices/fl/final-affidavit.pdf",
  validate("json", flFinalAffidavitPdfSchema),
  async (c) => {
    const { document, sample } = await renderFlFinalAffidavit(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("projectId"),
      c.req.valid("json"),
    );
    return new Response(noticePdf(document, { sample }).slice().buffer, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="florida-final-payment-affidavit.pdf"',
        "Cache-Control": "no-store",
      },
    });
  },
);

const txNoticeData = (
  s: Pick<TxNoticeSendDto, "kind" | "workMonth" | "recipient" | "method" | "sentOn" | "tracking">,
): JobEventData => ({
  txKind: s.kind,
  txWorkMonth: s.workMonth,
  txRecipient: s.recipient,
  txMethod: s.method,
  date: s.sentOn,
  tracking: s.tracking,
});

routes.post(
  "/:projectId/notices/tx/sends",
  editor,
  validate("json", txNoticeSendSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const { send, isSample } = await recordTxNoticeSend(
      c.var.ctx,
      c.var.tenant.orgId,
      projectId,
      c.var.tenant.userId,
      c.req.valid("json"),
    );
    await log(c, { id: projectId, isSample }, [
      { action: "tx_notice_recorded", subjectId: send.id, data: txNoticeData(send) },
    ]);
    return c.json(send, 201);
  },
);

routes.delete("/:projectId/notices/tx/sends/:sendId", editor, async (c) => {
  const projectId = c.req.param("projectId");
  const { send, isSample } = await deleteTxNoticeSend(
    c.var.ctx,
    c.var.tenant.orgId,
    projectId,
    c.req.param("sendId"),
  );
  await log(c, { id: projectId, isSample }, [
    { action: "tx_notice_deleted", subjectId: send.id, data: txNoticeData(send) },
  ]);
  return c.json({ ok: true });
});

// Files kept with a Texas notice of claim sent: the certified mail receipt, the return receipt or
// carrier's proof of receipt (§ 53.003(b)), the file-stamped affidavit for a § 53.055 copy (Crew
// and up to add or remove; any member lists and downloads). Helpers shared with the other notice
// files are further down.
routes.get("/:projectId/notices/tx/sends/:sendId/attachments", async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  return c.json(await listTxNoticeFiles(c.var.ctx, orgId, projectId, sendId));
});

routes.post("/:projectId/notices/tx/sends/:sendId/attachments", editor, async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  const added = await addTxNoticeFile(
    c.var.ctx,
    orgId,
    projectId,
    sendId,
    await noticeUpload(c),
    c.var.tenant.userId,
  );
  const p = await detail(c, projectId);
  await log(c, p, [
    {
      action: "tx_notice_file_added",
      subjectId: sendId,
      data: { ...txNoticeData(added.send), fileName: added.file.fileName },
    },
  ]);
  return c.json(added.file, 201);
});

routes.get("/:projectId/notices/tx/sends/:sendId/attachments/:attachmentId", async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  const id = c.req.param("attachmentId");
  const { row, body } = await getTxNoticeFile(c.var.ctx, orgId, projectId, sendId, id);
  return noticeFileResponse(row, body);
});

routes.delete(
  "/:projectId/notices/tx/sends/:sendId/attachments/:attachmentId",
  editor,
  async (c) => {
    const { orgId, projectId, sendId } = noticeIds(c);
    const { row, send } = await deleteTxNoticeFile(
      c.var.ctx,
      orgId,
      projectId,
      sendId,
      c.req.param("attachmentId"),
    );
    const p = await detail(c, projectId);
    await log(c, p, [
      {
        action: "tx_notice_file_deleted",
        subjectId: sendId,
        data: { ...txNoticeData(send), fileName: row.fileName },
      },
    ]);
    return c.json({ ok: true });
  },
);

// Files kept with a notice record: § 8118(b)'s mailing receipt or proof of delivery, the signed
// declaration (Crew and up to add or remove; any member lists and downloads).
const noticeIds = (c: {
  req: { param: (k: string) => string | undefined };
  var: AppEnv["Variables"];
}) => ({
  orgId: c.var.tenant.orgId,
  projectId: c.req.param("projectId") ?? "",
  sendId: c.req.param("sendId") ?? "",
});

/** One file from a multipart body (field `file`, optional `category`), refused before buffering. */
async function noticeUpload(c: {
  req: { header: (k: string) => string | undefined; formData: () => Promise<FormData> };
}): Promise<{ file: File; category: AttachmentCategory }> {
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
  return { file, category: raw as AttachmentCategory };
}

/** A kept file as a download: never rendered inline, never sniffed. */
const noticeFileResponse = (
  row: { contentType: string; sizeBytes: number; fileName: string },
  body: ReadableStream,
) =>
  new Response(body, {
    headers: {
      "Content-Type": row.contentType,
      "Content-Length": String(row.sizeBytes),
      // RFC 6266: an ASCII fallback plus the exact UTF-8 name.
      "Content-Disposition": `attachment; filename="${row.fileName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(row.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

routes.get("/:projectId/notices/ca/sends/:sendId/attachments", async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  return c.json(await listNoticeFiles(c.var.ctx, orgId, projectId, sendId));
});

routes.post("/:projectId/notices/ca/sends/:sendId/attachments", editor, async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  const added = await addNoticeFile(
    c.var.ctx,
    orgId,
    projectId,
    sendId,
    await noticeUpload(c),
    c.var.tenant.userId,
  );
  const p = await detail(c, projectId);
  await log(c, p, [
    {
      action: "ca_notice_file_added",
      subjectId: sendId,
      data: { recipient: added.recipient, fileName: added.file.fileName },
    },
  ]);
  return c.json(added.file, 201);
});

routes.get("/:projectId/notices/ca/sends/:sendId/attachments/:attachmentId", async (c) => {
  const { orgId, projectId, sendId } = noticeIds(c);
  const id = c.req.param("attachmentId");
  const { row, body } = await getNoticeFile(c.var.ctx, orgId, projectId, sendId, id);
  return noticeFileResponse(row, body);
});

routes.delete(
  "/:projectId/notices/ca/sends/:sendId/attachments/:attachmentId",
  editor,
  async (c) => {
    const { orgId, projectId, sendId } = noticeIds(c);
    const { row, recipient } = await deleteNoticeFile(
      c.var.ctx,
      orgId,
      projectId,
      sendId,
      c.req.param("attachmentId"),
    );
    const p = await detail(c, projectId);
    await log(c, p, [
      {
        action: "ca_notice_file_deleted",
        subjectId: sendId,
        data: { recipient, fileName: row.fileName },
      },
    ]);
    return c.json({ ok: true });
  },
);

routes.get("/:projectId/notices/ca/sends/:sendId/proof.pdf", async (c) => {
  const declarant = (c.req.query("declarant") ?? "").slice(0, 200);
  const { document, sample, recipient } = await caProofDocument(
    c.var.ctx,
    c.var.tenant.orgId,
    c.req.param("projectId"),
    c.req.param("sendId"),
    declarant,
  );
  return new Response(noticePdf(document, { sample }).slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="proof-of-notice-${recipient}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
});

// Davis-Bacon weekly certified payroll in the WH-347 layout (src/shared/certified-payroll.ts): the
// form is posted, checked and printed; nothing is stored (workers' names and ID numbers stay in the
// browser and the download). Every plan, viewers too: it reads only the job, to check it is this org's.
routes.post(
  "/:projectId/certified-payroll.pdf",
  validate("json", certifiedPayrollSchema),
  async (c) => {
    const project = await getProjectRow(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId"));
    const input = c.req.valid("json");
    const computed = computeCertifiedPayroll(input);
    if (hasErrors(computed)) {
      throw badRequest(
        computed.issues
          .filter((i) => i.level === "error")
          .map((i) => `${i.where}: ${i.message}`)
          .join("; "),
      );
    }
    const pdf = certifiedPayrollPdf(computed, { sample: project.isSample });
    return new Response(pdf.slice().buffer, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${certifiedPayrollFileName(input)}"`,
        "Cache-Control": "no-store",
      },
    });
  },
);

// The job's hours for a certified payroll week, from the company's crew timesheets
// (src/shared/timesheet-certified.ts): read by the certified payroll page to fill the WH-347 without
// the time.csv round-trip. Every member, as every member reads the timesheet weeks.
routes.get("/:projectId/certified-payroll/timesheet-hours", async (c) => {
  const project = await getProjectRow(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId"));
  return c.json(
    await certifiedPayrollHours(
      c.var.ctx,
      c.var.tenant.orgId,
      project.id,
      c.req.query("weekEnding") ?? "",
    ),
  );
});

// Contractor's sworn statement (Illinois, Michigan, a lender's or title company's) to go with a pay
// application (src/shared/sworn-statement.ts): posted, checked and printed; the PDF is not stored (the
// draft below is, when an editor saves it). Every
// plan, viewers too: it reads only the job, to check it is this org's.
routes.post(
  "/:projectId/sworn-statement.pdf",
  validate("json", swornStatementSchema),
  async (c) => {
    const project = await getProjectRow(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId"));
    const input = c.req.valid("json");
    const computed = computeSwornStatement(input);
    if (swornHasErrors(computed)) {
      throw badRequest(
        computed.issues
          .filter((i) => i.level === "error")
          .map((i) => `${i.where}: ${i.message}`)
          .join("; "),
      );
    }
    const pdf = swornStatementPdf(computed, { sample: project.isSample });
    return new Response(pdf.slice().buffer, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${swornStatementFileName(input)}"`,
        "Cache-Control": "no-store",
      },
    });
  },
);

// The job's sworn statement draft, kept between months so next month starts from this month's
// parties and paid column on any computer: everyone reads it, editors save and clear it.
routes.get("/:projectId/sworn-statement/draft", async (c) =>
  c.json(await getSwornDraft(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId"))),
);

routes.put(
  "/:projectId/sworn-statement/draft",
  editor,
  validate("json", swornDraftSchema),
  async (c) =>
    c.json(
      await saveSwornDraft(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("projectId"),
        c.var.tenant.userId,
        c.req.valid("json"),
      ),
    ),
);

routes.delete("/:projectId/sworn-statement/draft", editor, async (c) => {
  await clearSwornDraft(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId"));
  return c.json({ ok: true });
});

// Saved copies of the statement, one per pay application, so last month's prints again as it was
// signed after the draft has moved on: editors keep and remove them, everyone lists and prints them.
function checkedSworn(input: Parameters<typeof computeSwornStatement>[0]) {
  const computed = computeSwornStatement(input);
  if (swornHasErrors(computed)) {
    throw badRequest(
      computed.issues
        .filter((i) => i.level === "error")
        .map((i) => `${i.where}: ${i.message}`)
        .join("; "),
    );
  }
  return computed;
}

routes.get("/:projectId/sworn-statement/copies", async (c) =>
  c.json({
    copies: await listSwornCopies(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId")),
  }),
);

routes.post(
  "/:projectId/sworn-statement/copies",
  editor,
  validate("json", swornStatementSchema),
  async (c) => {
    const input = c.req.valid("json");
    const computed = checkedSworn(input);
    const kept = await keepSwornCopy(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("projectId"),
      c.var.tenant.userId,
      input,
      computed,
    );
    return c.json(kept, kept.replaced ? 200 : 201);
  },
);

routes.get("/:projectId/sworn-statement/copies/:copyId", async (c) =>
  c.json(
    await getSwornCopy(
      c.var.ctx,
      c.var.tenant.orgId,
      c.req.param("projectId"),
      c.req.param("copyId"),
    ),
  ),
);

routes.get("/:projectId/sworn-statement/copies/:copyId/statement.pdf", async (c) => {
  const project = await getProjectRow(c.var.ctx, c.var.tenant.orgId, c.req.param("projectId"));
  const copy = await getSwornCopy(c.var.ctx, c.var.tenant.orgId, project.id, c.req.param("copyId"));
  // Printed again from the statement as it was kept: the same checks it passed then still hold.
  const pdf = swornStatementPdf(computeSwornStatement(copy.statement), {
    sample: project.isSample,
  });
  return new Response(pdf.slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${swornStatementFileName(copy.statement)}"`,
      "Cache-Control": "no-store",
    },
  });
});

routes.delete("/:projectId/sworn-statement/copies/:copyId", editor, async (c) => {
  await deleteSwornCopy(
    c.var.ctx,
    c.var.tenant.orgId,
    c.req.param("projectId"),
    c.req.param("copyId"),
  );
  return c.json({ ok: true });
});

// The change order request to send the GC, as a PDF download (viewers too: it reads only).
routes.get("/:projectId/change-orders/:coId/request.pdf", async (c) => {
  const data = await loadChangeOrderRequest(
    c.var.ctx,
    c.var.tenant.orgId,
    c.req.param("projectId"),
    c.req.param("coId"),
  );
  return new Response(changeOrderPdf(data).slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${changeOrderFileName(data)}"`,
      "Cache-Control": "no-store",
    },
  });
});

// The request plus its backup files (not the signed copy) in one PDF to send the GC (viewers too).
routes.get("/:projectId/change-orders/:coId/packet.pdf", async (c) => {
  const packet = await buildChangeOrderPacket(
    c.var.ctx,
    c.var.tenant.orgId,
    c.req.param("projectId"),
    c.req.param("coId"),
  );
  return packetResponse(packet);
});

routes.put(
  "/:projectId/change-orders/:coId/schedule",
  editor,
  validate("json", changeOrderScheduleSchema),
  async (c) => {
    const projectId = c.req.param("projectId");
    const coId = c.req.param("coId");
    const { scheduleDays } = c.req.valid("json");
    const before = findCo(await detail(c, projectId), coId);
    await setChangeOrderSchedule(c.var.ctx, c.var.tenant.orgId, projectId, coId, scheduleDays);
    const p = await detail(c, projectId);
    const co = findCo(p, coId);
    if (co && before?.scheduleDays !== co.scheduleDays) {
      await log(c, p, [
        {
          action: "change_order_time_changed",
          subjectId: coId,
          data: { ...coData(co), scheduleDays: co.scheduleDays },
        },
      ]);
    }
    return c.json(p);
  },
);

routes.post("/:projectId/change-orders/:coId/reject", editor, async (c) => {
  const projectId = c.req.param("projectId");
  const coId = c.req.param("coId");
  await rejectChangeOrder(c.var.ctx, c.var.tenant.orgId, projectId, coId);
  const p = await detail(c, projectId);
  const co = findCo(p, coId);
  if (co) await log(c, p, [{ action: "change_order_rejected", subjectId: coId, data: coData(co) }]);
  return c.json(p);
});

routes.delete("/:projectId/change-orders/:coId", editor, async (c) => {
  const projectId = c.req.param("projectId");
  const coId = c.req.param("coId");
  const before = findCo(await detail(c, projectId), coId);
  await deleteChangeOrder(c.var.ctx, c.var.tenant.orgId, projectId, coId);
  // Its file rows cascaded with it; clear the stored objects too.
  await purgeFiles(c.var.ctx, changeOrderPrefix(c.var.tenant.orgId, projectId, coId));
  const p = await detail(c, projectId);
  if (before) {
    await log(c, p, [
      {
        action: "change_order_deleted",
        subjectId: coId,
        data: { ...coData(before), description: before.description },
      },
    ]);
  }
  return c.json(p);
});

// Files on a change order (its pricing backup, photos, the signed copy): readable by every member,
// added or deleted by editors, on any status (the signed copy arrives after approval).
const coIds = (c: { req: { param: (k: string) => string }; var: AppEnv["Variables"] }) => ({
  orgId: c.var.tenant.orgId,
  projectId: c.req.param("projectId"),
  coId: c.req.param("coId"),
});

// One change order's own history (entered, sent, contract time, approved or rejected, files), newest
// first: the job history's rows for that change order. Any member; 404 for a change order that is not
// on this job (a deleted one's rows stay in the job history).
const coHistory = async (c: Parameters<typeof coIds>[0]) => {
  const { orgId, projectId, coId } = coIds(c);
  const p = await detail(c, projectId);
  const co = findCo(p, coId);
  if (!co) throw notFound("Change order");
  const items = await listJobEvents(c.var.ctx, orgId, p.id, coId);
  return { co, items: items.filter((e) => e.action.startsWith("change_order_")) };
};

routes.get("/:projectId/change-orders/:coId/history", async (c) => {
  return c.json({ items: (await coHistory(c)).items });
});

// The same rows as a CSV, for a change order dispute file (oldest first, like the job's CSV).
routes.get("/:projectId/change-orders/:coId/history.csv", async (c) => {
  const { co, items } = await coHistory(c);
  const name = co.number.replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 40) || "change-order";
  return new Response(jobHistoryCsv(items), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="change-order-${name}-history.csv"`,
      "Cache-Control": "no-store",
    },
  });
});

routes.get("/:projectId/change-orders/:coId/attachments", async (c) => {
  const { orgId, projectId, coId } = coIds(c);
  return c.json(await listChangeOrderAttachments(c.var.ctx, orgId, projectId, coId));
});

routes.post("/:projectId/change-orders/:coId/attachments", editor, async (c) => {
  const { orgId, projectId, coId } = coIds(c);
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
  const added = await addChangeOrderAttachment(
    c.var.ctx,
    orgId,
    projectId,
    coId,
    { file, category: raw as AttachmentCategory },
    c.var.tenant.userId,
  );
  const p = await detail(c, projectId);
  const co = findCo(p, coId);
  if (co) {
    await log(c, p, [
      {
        action: "change_order_file_added",
        subjectId: coId,
        data: { changeOrderNumber: co.number, fileName: added.fileName },
      },
    ]);
  }
  return c.json(added, 201);
});

// The job's delay log (one activity's or every one, in a date range) printed and kept with the change
// order as backup for the time it asks for, under the same file rules as an upload.
routes.post(
  "/:projectId/change-orders/:coId/delay-backup",
  editor,
  validate("json", delayBackupSchema),
  async (c) => {
    const { orgId, projectId, coId } = coIds(c);
    const doc = await loadDelayLogDocument(c.var.ctx, orgId, projectId, c.req.valid("json"), coId);
    if (doc.log.dayCount === 0) {
      throw badRequest("No daily report in that range records hours lost or a delayed activity");
    }
    const file = new File([delayLogPdf(doc).slice().buffer], delayLogFileName(doc), {
      type: "application/pdf",
    });
    const added = await addChangeOrderAttachment(
      c.var.ctx,
      orgId,
      projectId,
      coId,
      { file, category: "backup" },
      c.var.tenant.userId,
    );
    const p = await detail(c, projectId);
    const co = findCo(p, coId);
    if (co) {
      await log(c, p, [
        {
          action: "change_order_file_added",
          subjectId: coId,
          data: { changeOrderNumber: co.number, fileName: added.fileName },
        },
      ]);
    }
    return c.json(added, 201);
  },
);

// One daily report (with its photos and files, or alone) printed and kept with the change order as
// backup: the day the extra work or the conditions were recorded, under the same file rules as an
// upload. A copy as of now; editing the report later does not change what the GC was sent.
routes.post(
  "/:projectId/change-orders/:coId/daily-report-backup",
  editor,
  validate("json", dailyReportBackupSchema),
  async (c) => {
    const { orgId, projectId, coId } = coIds(c);
    const p = await detail(c, projectId);
    const co = findCo(p, coId);
    if (!co) throw notFound("Change order");
    const { reportId, withFiles } = c.req.valid("json");
    // 404 when the report is not on this job of this company.
    const doc = await loadDailyReportDocument(c.var.ctx, orgId, projectId, { reportId });
    let bytes: Uint8Array;
    let name: string;
    if (withFiles) {
      const packet = await buildDailyReportPacket(c.var.ctx, orgId, projectId, reportId);
      bytes = new Uint8Array(packet.length);
      let at = 0;
      for (const chunk of packet.chunks) {
        bytes.set(chunk, at);
        at += chunk.length;
      }
      name = packet.included.length ? packet.fileName : dailyReportFileName(doc);
      if (!packet.included.length) bytes = dailyReportPdf(doc);
    } else {
      bytes = dailyReportPdf(doc);
      name = dailyReportFileName(doc);
    }
    const file = new File([bytes.slice().buffer], name, { type: "application/pdf" });
    const added = await addChangeOrderAttachment(
      c.var.ctx,
      orgId,
      projectId,
      coId,
      { file, category: "backup" },
      c.var.tenant.userId,
    );
    await log(c, p, [
      {
        action: "change_order_file_added",
        subjectId: coId,
        data: { changeOrderNumber: co.number, fileName: added.fileName },
      },
    ]);
    return c.json(added, 201);
  },
);

routes.get("/:projectId/change-orders/:coId/attachments/:attachmentId", async (c) => {
  const { orgId, projectId, coId } = coIds(c);
  const id = c.req.param("attachmentId");
  const { row, body } = await getChangeOrderAttachmentFile(c.var.ctx, orgId, projectId, coId, id);
  return new Response(body, {
    headers: {
      "Content-Type": row.contentType,
      "Content-Length": String(row.sizeBytes),
      // RFC 6266: an ASCII fallback plus the exact UTF-8 name.
      "Content-Disposition": `attachment; filename="${row.fileName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(row.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

routes.delete("/:projectId/change-orders/:coId/attachments/:attachmentId", editor, async (c) => {
  const { orgId, projectId, coId } = coIds(c);
  const row = await deleteChangeOrderAttachment(
    c.var.ctx,
    orgId,
    projectId,
    coId,
    c.req.param("attachmentId"),
  );
  const p = await detail(c, projectId);
  const co = findCo(p, coId);
  if (co) {
    await log(c, p, [
      {
        action: "change_order_file_deleted",
        subjectId: coId,
        data: { changeOrderNumber: co.number, fileName: row.fileName },
      },
    ]);
  }
  return c.json({ ok: true });
});

export default routes;
