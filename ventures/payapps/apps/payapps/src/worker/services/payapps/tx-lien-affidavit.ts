// The Texas lien affidavit (Tex. Prop. Code § 53.054) drafted from the job, under the Texas notice
// log's "Lien affidavit for unpaid work" box (Crew plan and up to print, like the notices). It fills
// what the job holds: the company as claimant, the unpaid amount on the job's sent pay apps, the
// owner, the GC on the job as the party the company was employed by and as the original contractor,
// and, for a subcontractor or supplier, the months the pay apps leave unpaid (§ 53.054(a)(3)) and
// every notice of claim recorded as sent to the owner, with its date and method (§ 53.054(a)(8),
// src/shared/tx-notices.ts). The county and the legal description are the user's to type: PayApps
// holds a street address, which may not be "legally sufficient for identification". A homestead
// adds § 53.254(f)'s notice at the top. Printing saves nothing; the filing day is saved in the same
// box. Wording and checks: packages/lien-waivers/src/tx-affidavit.ts. Not legal advice.
//
// The retainage version (`retainage`, under the "Retainage (§ 53.057)" box): the same § 53.054 items
// claiming a lien for unpaid retainage (§ 53.052(d)), with the amount as the retainage held on the
// latest sent pay app, every month the sent pay apps bill (the work the retainage came from), and
// how and when the original contract ended, from the dates saved in that box.
import { renderNotice, txLienAffidavit } from "@lien-waivers";
import type { TxLienAffidavitPdfBody } from "@shared/api/schemas";
import type { TxLienAffidavitDto } from "@shared/api/types";
import { nameAndAddress } from "@shared/company-contact";
import { formatCents } from "@shared/money";
import {
  txAffidavitMonths,
  txAffidavitNoticeLines,
  txBilledMonths,
  txUnpaidMonths,
} from "@shared/tx-notices";
import { and, asc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { projects, txNoticeSends } from "../../db/schema";
import { notFound } from "../../lib/errors";
import { assertLienWaivers, orgPlan } from "../billing";
import { txAppBalances } from "./tx-notices";
import { fieldErrors, orgContact } from "./waivers";

export async function txLienAffidavitDraft(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  opts: { retainage?: boolean } = {},
): Promise<TxLienAffidavitDto> {
  const retainage = opts.retainage === true;
  const [p, rows, { plan }, contact, money] = await Promise.all([
    ctx.db
      .select({
        location: projects.location,
        ownerName: projects.ownerName,
        gcName: projects.gcName,
        gcAddress: projects.gcAddress,
        txProjectKind: projects.txProjectKind,
        txOriginalEndedOn: projects.txOriginalEndedOn,
        txOriginalEndedHow: projects.txOriginalEndedHow,
        propertyCounty: projects.propertyCounty,
      })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
      .get(),
    ctx.db
      .select()
      .from(txNoticeSends)
      .where(and(eq(txNoticeSends.orgId, orgId), eq(txNoticeSends.projectId, projectId)))
      .orderBy(asc(txNoticeSends.sentOn), asc(txNoticeSends.createdAt))
      .all(),
    orgPlan(ctx, orgId),
    orgContact(ctx, orgId),
    txAppBalances(ctx, orgId, projectId),
  ]);
  if (!p) throw notFound("Project");
  // The months do not depend on the residential flag (only their notice dates do).
  const months = retainage
    ? txBilledMonths(money.balances)
    : txUnpaidMonths(money.balances, rows, p.txProjectKind === "residential");
  const notices = txAffidavitNoticeLines(
    rows.map((r) => ({
      kind: r.kind,
      workMonth: r.workMonth,
      recipient: r.recipient,
      sentOn: r.sentOn,
      method: r.method,
      tracking: r.tracking,
    })),
  );
  const gc = [p.gcName, p.gcAddress].filter(Boolean).join("\n");
  // § 53.054(a)(7): "the claimant's name, mailing address": the company's saved address (0121).
  const prefill: Record<string, string> = { claimant: nameAndAddress(contact) };
  const amount = retainage ? money.retainageHeldCents : money.outstandingCents;
  if (amount > 0) prefill.amountClaimed = formatCents(amount);
  // Saved together (txRetainageDatesSchema), so the day comes with how the contract ended.
  if (retainage && p.txOriginalEndedOn && p.txOriginalEndedHow) {
    prefill.originalContractEnded = `${p.txOriginalEndedHow} on ${p.txOriginalEndedOn}`;
  }
  if (p.ownerName) prefill.owner = p.ownerName;
  // Filed with this county's clerk (§ 53.052(e)), from the job.
  if (p.propertyCounty) prefill.county = p.propertyCounty;
  if (gc) {
    prefill.employedBy = gc;
    prefill.originalContractor = gc;
  }
  const workMonths = txAffidavitMonths(months);
  if (workMonths) prefill.workMonths = workMonths;
  if (notices) prefill.noticesSent = notices;
  const n = txLienAffidavit({ retainage });
  return {
    enabled: plan.lienWaivers,
    kind: retainage ? "retainage" : "work",
    retainageHeldCents: money.retainageHeldCents,
    originalEndedOn: p.txOriginalEndedOn ?? null,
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
    unpaidMonthCount: months.length,
    ownerNoticeCount: notices ? notices.split("\n").length : 0,
  };
}

/** The filled affidavit, checked by the package; throws with every field problem at once. */
export async function renderTxLienAffidavit(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  input: TxLienAffidavitPdfBody,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await ctx.db
    .select({ isSample: projects.isSample })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  if (!p) throw notFound("Project");
  const r = renderNotice(
    txLienAffidavit({ homestead: input.homestead === true, retainage: input.retainage === true }),
    input.fields,
  );
  if (!r.ok) throw fieldErrors(r.errors);
  return { document: r.document, sample: p.isSample };
}
