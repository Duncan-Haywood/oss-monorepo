// Florida's Claim of Lien (Fla. Stat. § 713.08) drafted from the job, under the Florida notice
// panel's "Notices served (Florida)" (Crew plan and up to print, like the notices). It fills what the
// job holds: the company as lienor, the GC as the party contracted with, the owner, the property's
// county, the contract sum to date on the latest sent pay app as the total value, what the sent pay
// apps leave unpaid plus the retainage held as the amount unpaid, the first day furnished (saved for
// the Notice to Owner) and the last (saved on the lien deadline panel), and each Notice to Owner and
// copy recorded in the log, with the day it counts as served (packages/lien-waivers, fl-service.ts)
// and how it went. The legal description and the notary's state and county are the user's to type.
// The 90 days to record (§ 713.08(5)) count from the last day furnished. Printing saves nothing.
// Wording and checks: packages/lien-waivers/src/fl-lien.ts. Not legal advice.
import {
  FL_SERVICE_METHOD_LABELS,
  type FlNoticeRecipient,
  flClaimOfLien,
  flContestSuitBy,
  flLienEnforceBy,
  flLienRecordBy,
  flLienServeBy,
  flNoticeService,
  renderNotice,
} from "@lien-waivers";
import type { FlClaimOfLienPdfBody, FlLienRecordedBody } from "@shared/api/schemas";
import type { FlClaimOfLienDto } from "@shared/api/types";
import { cleanAddress } from "@shared/company-contact";
import { formatCents } from "@shared/money";
import { and, asc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { flNoticeSends, projects } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { assertLienWaivers, orgPlan } from "../billing";
import { txAppBalances } from "./tx-notices";
import { fieldErrors, orgContact } from "./waivers";

type SendRow = typeof flNoticeSends.$inferSelect;

/** The day a record counts as served: by fl-service.ts's rule once the first day is saved, else the day sent. */
function servedOn(r: SendRow, firstFurnishedOn: string | null): string | null {
  if (!firstFurnishedOn) return r.sentOn;
  try {
    return flNoticeService(firstFurnishedOn, {
      method: r.method,
      on: r.sentOn,
      deliveredOn: r.deliveredOn,
      returned: r.returnedAs,
    }).servedOn;
  } catch {
    return r.sentOn;
  }
}

/** "Certified mail 9407 ..." for the form's "by ____". */
function methodText(r: SendRow): string {
  const label = FL_SERVICE_METHOD_LABELS[r.method] ?? r.method;
  const how = r.method === "posting" ? "Posted on the site" : label;
  return [how, r.tracking?.trim()].filter(Boolean).join(" ");
}

/** The earliest record to `recipient` that has a served day, with that day. */
function firstServed(rows: readonly SendRow[], recipient: FlNoticeRecipient, first: string | null) {
  for (const r of rows) {
    if (r.recipient !== recipient) continue;
    const on = servedOn(r, first);
    if (on) return { row: r, on };
  }
  return null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The claim as recorded, with its 15-day serve-by day (§ 713.08(4)(c)), its one-year enforce-by day
 * (§ 713.22(1)) and, once the owner's notice of contest is served, the 60-day suit-by day
 * (§ 713.22(2)); null when not entered.
 */
export function recordedOf(p: {
  flLienRecordedOn: string | null;
  flLienRecording: string | null;
  flLienServedOn: string | null;
  flLienContestServedOn?: string | null;
}): FlClaimOfLienDto["recorded"] {
  if (!p.flLienRecordedOn || !ISO.test(p.flLienRecordedOn)) return null;
  const contest =
    p.flLienContestServedOn && ISO.test(p.flLienContestServedOn) ? p.flLienContestServedOn : null;
  return {
    recordedOn: p.flLienRecordedOn,
    recording: p.flLienRecording ?? null,
    servedOn: p.flLienServedOn ?? null,
    serveBy: flLienServeBy(p.flLienRecordedOn),
    enforceBy: flLienEnforceBy(p.flLienRecordedOn),
    contestServedOn: contest,
    contestSuitBy: contest ? flContestSuitBy(contest) : null,
  };
}

export async function flClaimOfLienDraft(
  ctx: AppContext,
  orgId: string,
  projectId: string,
): Promise<FlClaimOfLienDto> {
  const [p, rows, { plan }, contact, money] = await Promise.all([
    ctx.db
      .select({
        location: projects.location,
        ownerName: projects.ownerName,
        gcName: projects.gcName,
        propertyCounty: projects.propertyCounty,
        flFirstFurnishedOn: projects.flFirstFurnishedOn,
        lastFurnishedOn: projects.lastFurnishedOn,
        flLienRecordedOn: projects.flLienRecordedOn,
        flLienRecording: projects.flLienRecording,
        flLienServedOn: projects.flLienServedOn,
        flLienContestServedOn: projects.flLienContestServedOn,
      })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
      .get(),
    ctx.db
      .select()
      .from(flNoticeSends)
      .where(and(eq(flNoticeSends.orgId, orgId), eq(flNoticeSends.projectId, projectId)))
      .orderBy(asc(flNoticeSends.sentOn), asc(flNoticeSends.createdAt))
      .all(),
    orgPlan(ctx, orgId),
    orgContact(ctx, orgId),
    txAppBalances(ctx, orgId, projectId),
  ]);
  if (!p) throw notFound("Project");
  const first = p.flFirstFurnishedOn ?? null;
  const unpaidCents = money.outstandingCents + money.retainageHeldCents;

  const prefill: Record<string, string> = { notaryState: "Florida", lienorName: contact.name };
  // In the middle of a sentence ("whose address is ____;"), so on one line.
  const address = cleanAddress(contact.mailingAddress).split("\n").filter(Boolean).join(", ");
  if (address) prefill.lienorAddress = address;
  if (p.gcName) prefill.contractedWith = p.gcName;
  if (p.ownerName) prefill.owner = p.ownerName;
  if (p.propertyCounty) prefill.propertyCounty = p.propertyCounty;
  if (money.contractSumToDateCents > 0) {
    prefill.totalValue = formatCents(money.contractSumToDateCents);
  }
  if (unpaidCents > 0) prefill.amountUnpaid = formatCents(unpaidCents);
  if (first) prefill.firstFurnishedOn = first;
  if (p.lastFurnishedOn) prefill.lastFurnishedOn = p.lastFurnishedOn;

  const owner = firstServed(rows, "owner", first);
  if (owner) {
    prefill.ntoServedOn = owner.on;
    prefill.ntoServedBy = methodText(owner.row);
  }
  const gcCopy = firstServed(rows, "contractor", first);
  if (gcCopy) {
    prefill.contractorCopyOn = gcCopy.on;
    prefill.contractorCopyBy = methodText(gcCopy.row);
  }
  const subCopy = firstServed(rows, "subcontractor", first);
  if (subCopy) {
    const name = subCopy.row.recipientNameAddress.split(/\r?\n/)[0]?.trim();
    if (name) prefill.subcontractorName = name;
    prefill.subcontractorCopyOn = subCopy.on;
    prefill.subcontractorCopyBy = methodText(subCopy.row);
  }

  const n = flClaimOfLien();
  return {
    enabled: plan.lienWaivers,
    notice: {
      id: n.id,
      title: n.title,
      citation: n.citation.text,
      officialUrl: n.citation.officialUrl,
      sendTo: n.sendTo,
      fields: n.fields.map((f) => ({ ...f })),
      notes: [...n.notes],
    },
    prefill,
    location: p.location ?? null,
    outstandingCents: money.outstandingCents,
    retainageHeldCents: money.retainageHeldCents,
    contractSumToDateCents: money.contractSumToDateCents,
    lastFurnishedOn: p.lastFurnishedOn ?? null,
    recordBy:
      p.lastFurnishedOn && /^\d{4}-\d{2}-\d{2}$/.test(p.lastFurnishedOn)
        ? flLienRecordBy(p.lastFurnishedOn)
        : null,
    ownerNoticeServed: owner !== null,
    recorded: recordedOf(p),
  };
}

/** The filled claim, checked by the package; throws with every field problem at once. */
export async function renderFlClaimOfLien(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  input: FlClaimOfLienPdfBody,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await ctx.db
    .select({ isSample: projects.isSample })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  if (!p) throw notFound("Project");
  const r = renderNotice(flClaimOfLien(), input.fields);
  if (!r.ok) throw fieldErrors(r.errors);
  return { document: r.document, sample: p.isSample };
}

/**
 * Save or clear the claim as the clerk recorded it, the day it was served on the owner and the day an
 * owner's notice of contest was served on the company (editors, Crew and up). A served day needs a
 * recorded day; serving before recording is allowed (§ 713.08(4)(c) says "before recording or within
 * 15 days after"). A contest served before the claim was recorded is refused: it contests a recorded
 * claim (§ 713.22(2)). Omitting `contestServedOn` keeps the saved day; clearing the recording clears it.
 */
export async function setFlLienRecorded(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  input: FlLienRecordedBody,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await ctx.db
    .select({
      isSample: projects.isSample,
      flLienRecordedOn: projects.flLienRecordedOn,
      flLienRecording: projects.flLienRecording,
      flLienServedOn: projects.flLienServedOn,
      flLienContestServedOn: projects.flLienContestServedOn,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  if (!p) throw notFound("Project");
  const recordedOn = input.recordedOn;
  const recording = recordedOn ? input.recording?.trim() || null : null;
  const servedOn = recordedOn ? (input.servedOn ?? null) : null;
  if (!recordedOn && input.servedOn) {
    throw badRequest("Enter the day the claim was recorded before the day it was served");
  }
  if (!recordedOn && input.contestServedOn) {
    throw badRequest(
      "Enter the day the claim was recorded before the day a notice of contest was served",
    );
  }
  const contestServedOn = recordedOn
    ? input.contestServedOn === undefined
      ? (p.flLienContestServedOn ?? null)
      : input.contestServedOn
    : null;
  if (recordedOn && contestServedOn && contestServedOn < recordedOn) {
    throw badRequest(
      "A notice of contest is served after the claim is recorded: check the two days",
    );
  }
  await ctx.db
    .update(projects)
    .set({
      flLienRecordedOn: recordedOn,
      flLienRecording: recording,
      flLienServedOn: servedOn,
      flLienContestServedOn: contestServedOn,
    })
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)));
  const next = {
    flLienRecordedOn: recordedOn,
    flLienRecording: recording,
    flLienServedOn: servedOn,
    flLienContestServedOn: contestServedOn,
  };
  return {
    recorded: recordedOf(next),
    changed:
      (p.flLienRecordedOn ?? null) !== recordedOn ||
      (p.flLienRecording ?? null) !== recording ||
      (p.flLienServedOn ?? null) !== servedOn ||
      (p.flLienContestServedOn ?? null) !== contestServedOn,
    isSample: p.isSample,
  };
}
