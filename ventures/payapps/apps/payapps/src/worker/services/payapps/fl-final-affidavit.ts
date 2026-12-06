// Florida's Contractor's Final Payment Affidavit (Fla. Stat. § 713.06(3)(d)1) drafted from the job,
// beside the claim of lien under the Florida notice panel (Crew plan and up to print, like the
// notices). It is the contractor's (the company with the direct contract with the owner): given to
// the owner when final payment is due, and at least 5 days before suing on the lien. It fills the
// company as contractor, the job's owner (or, with none saved, the party billed), what the sent pay
// apps leave unpaid plus the retainage held as the final payment, and one line per vendor on the
// job's subcontracts and purchase orders for the user to put the amount due on, or delete when paid:
// PayApps records what is committed and invoiced, not what has been paid, so no amount is guessed.
// Printing saves nothing. Wording and checks: packages/lien-waivers/src/fl-final-affidavit.ts. Not
// legal advice.
import {
  flFinalPaymentAffidavit,
  formatLienorsDue,
  parseLienorsDue,
  renderNotice,
} from "@lien-waivers";
import type { FlFinalAffidavitPdfBody } from "@shared/api/schemas";
import type { FlFinalAffidavitDto } from "@shared/api/types";
import { formatCents } from "@shared/money";
import { and, asc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { jobCostCommitments, projects } from "../../db/schema";
import { notFound } from "../../lib/errors";
import { assertLienWaivers, orgPlan } from "../billing";
import { txAppBalances } from "./tx-notices";
import { fieldErrors, orgContact } from "./waivers";

/** Each vendor once, in the order first committed, spelling as first typed (case-insensitive match). */
export function distinctVendors(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const name = raw.replace(/\s+/g, " ").trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

export async function flFinalAffidavitDraft(
  ctx: AppContext,
  orgId: string,
  projectId: string,
): Promise<FlFinalAffidavitDto> {
  const [p, commitments, { plan }, contact, money] = await Promise.all([
    ctx.db
      .select({ ownerName: projects.ownerName, gcName: projects.gcName })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
      .get(),
    ctx.db
      .select({ vendor: jobCostCommitments.vendor })
      .from(jobCostCommitments)
      .where(and(eq(jobCostCommitments.orgId, orgId), eq(jobCostCommitments.projectId, projectId)))
      .orderBy(asc(jobCostCommitments.committedOn), asc(jobCostCommitments.createdAt))
      .all(),
    orgPlan(ctx, orgId),
    orgContact(ctx, orgId),
    txAppBalances(ctx, orgId, projectId),
  ]);
  if (!p) throw notFound("Project");
  const finalCents = money.outstandingCents + money.retainageHeldCents;
  const vendors = distinctVendors(commitments.map((c) => c.vendor));

  const prefill: Record<string, string> = { contractorName: contact.name };
  const owner = p.ownerName?.trim() || p.gcName?.trim();
  if (owner) prefill.owner = owner;
  if (finalCents > 0) prefill.finalPaymentAmount = formatCents(finalCents);
  // A line per vendor, its amount left for the user: a line without one is refused on printing.
  if (vendors.length > 0) prefill.lienorsDue = vendors.map((v) => `${v}: `).join("\n");

  const n = flFinalPaymentAffidavit();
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
    outstandingCents: money.outstandingCents,
    retainageHeldCents: money.retainageHeldCents,
    ownerFromJob: Boolean(p.ownerName?.trim()),
    vendors,
  };
}

/** The filled affidavit, checked by the package; throws with every field problem at once. */
export async function renderFlFinalAffidavit(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  input: FlFinalAffidavitPdfBody,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await ctx.db
    .select({ isSample: projects.isSample })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  if (!p) throw notFound("Project");
  const fields = { ...input.fields };
  // "None", or each line as "Name: $amount", once the package has read it (errors are its own).
  try {
    fields.lienorsDue = formatLienorsDue(parseLienorsDue(fields.lienorsDue ?? ""));
    if (!input.fields.lienorsDue?.trim()) fields.lienorsDue = "";
  } catch {
    // Left as typed: renderNotice's check names the line.
  }
  const r = renderNotice(flFinalPaymentAffidavit(), fields);
  if (!r.ok) throw fieldErrors(r.errors);
  return { document: r.document, sample: p.isSample };
}
