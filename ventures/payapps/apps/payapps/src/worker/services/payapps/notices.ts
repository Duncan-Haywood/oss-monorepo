// Preliminary notices of the right to a lien for a job (Crew plan and up, with lien waivers). A
// sub or supplier sends one to the property's record owner early in the job where a state's statute
// prescribes it. Wording comes only from packages/lien-waivers (Arizona's § 33-992.01 twenty day
// notice, Michigan's MCL 570.1109 and Ohio's § 1311.05 notices of furnishing, California's §§ 8102 and 8202 for
// private works, Florida's Notice to Owner, § 713.06(2)(c), Texas' notices of claim, §§ 53.056 and
// 53.057, and Wyoming's § 29-10-101(a) today);
// a state with no encoded notice gets none. Printing saves nothing: the notice is filled from the
// job and the org, checked by the package, and returned as a PDF. For California the company can
// also record each notice it gave (who, how, when, where) and enter the day it first furnished work:
// PayApps then counts § 8204(a)'s 20 days, flags a late notice, prints the § 8118 proof of notice
// declaration for each one, and the cash report reminds until the owner and direct contractor have
// one recorded. Florida's log of notices served is in fl-notices.ts, Texas' notices of claim in
// tx-notices.ts. Not legal advice; see the
// package README.
import {
  CA_NOTICE_METHOD_LABELS,
  CA_NOTICE_METHODS,
  CA_NOTICE_RECIPIENT_LABELS,
  CA_NOTICE_RECIPIENTS,
  type CaNoticeRecipient,
  caNoticeCompleteOn,
  caNoticeDueOn,
  caNoticeTiming,
  caProofOfNotice,
  type NoticeForm,
  normalizeState,
  noticeById,
  noticeForms,
  renderNotice,
  US_STATES,
} from "@lien-waivers";
import type { CaNoticeSendBody } from "@shared/api/schemas";
import type {
  CaNoticeLogDto,
  CaNoticeSendDto,
  NoticeFormDto,
  NoticeOverviewDto,
} from "@shared/api/types";
import { companyContactPrefill, nameAddressPhone, nameAndAddress } from "@shared/company-contact";
import { formatCents } from "@shared/money";
import { jobAddress, propertyPlacePrefill } from "@shared/property-place";
import { and, asc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { changeOrderItems, changeOrders, lienNoticeSends, projects } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { assertLienWaivers, orgPlan } from "../billing";
import { flNoticeLog } from "./fl-notices";
import { noticeFileCounts, noticeFilesKept, purgeNoticeFiles } from "./notice-files";
import { txNoticeLog } from "./tx-notices";
import { fieldErrors, orgContact, orgName } from "./waivers";

function parseState(state: string) {
  try {
    return normalizeState(state);
  } catch {
    throw badRequest(`Unknown US state code: ${state}`);
  }
}

/** The job's saved property state, when it is one the package knows (else null, never a 400). */
function savedState(code: string | null | undefined): string | null {
  if (!code) return null;
  try {
    return normalizeState(code);
  } catch {
    return null;
  }
}

async function loadProject(ctx: AppContext, orgId: string, projectId: string) {
  const p = await ctx.db
    .select({
      name: projects.name,
      location: projects.location,
      ownerName: projects.ownerName,
      gcName: projects.gcName,
      gcAddress: projects.gcAddress,
      originalContractSumCents: projects.originalContractSumCents,
      caFirstFurnishedOn: projects.caFirstFurnishedOn,
      propertyCounty: projects.propertyCounty,
      propertyCity: projects.propertyCity,
      lienState: projects.lienState,
      isSample: projects.isSample,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  if (!p) throw notFound("Project");
  return p;
}

/** The net of the job's approved change orders, for the notice's estimate of the total price. */
async function approvedChangeCents(ctx: AppContext, orgId: string, projectId: string) {
  const rows = await ctx.db
    .select({ amountCents: changeOrderItems.amountCents })
    .from(changeOrderItems)
    .innerJoin(changeOrders, eq(changeOrderItems.changeOrderId, changeOrders.id))
    .where(
      and(
        eq(changeOrderItems.orgId, orgId),
        eq(changeOrders.orgId, orgId),
        eq(changeOrders.projectId, projectId),
        eq(changeOrders.status, "approved"),
      ),
    )
    .all();
  return rows.reduce((s, r) => s + r.amountCents, 0);
}

const noticeDto = (n: NoticeForm): NoticeFormDto => ({
  id: n.id,
  title: n.title,
  citation: n.citation.text,
  officialUrl: n.citation.officialUrl,
  sendTo: n.sendTo,
  fields: n.fields.map((f) => ({ ...f })),
  notes: [...n.notes],
});

/**
 * States whose notice forms accept the street address as the property description (Georgia's and
 * Mississippi's affidavits of nonpayment), so the job's address joins its name in that blank.
 */
export const STREET_ADDRESS_DESCRIBES: ReadonlySet<string> = new Set(["GA", "MS"]);

/** States with an encoded notice, from the package (so a new state shows up by itself). */
export const NOTICE_STATES: readonly string[] = US_STATES.filter(
  (code) => noticeForms(code).length > 0,
);

export async function noticeOverview(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  stateQuery?: string,
): Promise<NoticeOverviewDto> {
  const [p, { plan }, contact] = await Promise.all([
    loadProject(ctx, orgId, projectId),
    orgPlan(ctx, orgId),
    orgContact(ctx, orgId),
  ]);
  const claimant = contact.name;
  // The query's state, else the job's property state (set on the new-job form or the lien panel).
  const state = stateQuery ? parseState(stateQuery) : savedState(p.lienState);
  const prefill: Record<string, string> = {
    // Wyoming's "Name, address and telephone number ... and contact person": the company's own,
    // saved once (migration 0121); the contact person is the user's to add.
    claimantContact: nameAddressPhone(contact),
    // The address and telephone blanks of Arizona's, Florida's, Michigan's and Ohio's notices.
    ...companyContactPrefill(contact),
    propertyDescription: p.name,
    signedDate: ctx.now().toISOString().slice(0, 10),
  };
  // The street address with the town and state the job keeps apart (`jobAddress`).
  const address = jobAddress(p);
  if (address) prefill.propertyAddress = address;
  // Georgia's and Mississippi's affidavits of nonpayment take the street address as the property
  // description ("metes and bounds ..., the land lot district, block and lot number, or street
  // address", the forms' own text in packages/lien-waivers/src/ga-affidavit.ts and ms.ts),
  // as their waivers already prefill it. Elsewhere the blank asks a legal description (Florida's
  // claim of lien, Texas' lien affidavit) or sits beside its own address line (Wyoming), so the
  // job's name alone stays there.
  if (address && state && STREET_ADDRESS_DESCRIBES.has(state))
    prefill.propertyDescription = [p.name, address].join(", ");
  // California's items (§§ 8102, 8202), from what the job already holds. The relationship to the
  // parties is left for the user: PayApps does not know whether they are a sub or a supplier.
  if (p.ownerName) prefill.ownerNameAddress = p.ownerName;
  prefill.directContractor = [p.gcName, p.gcAddress].filter(Boolean).join("\n");
  prefill.hiredBy = p.gcName;
  prefill.siteDescription = [p.name, address].filter(Boolean).join(", ");
  // California's "Your company: name, address and relationship to the parties".
  prefill.claimant = nameAndAddress(contact);
  // Florida's Notice to Owner (§ 713.06(2)(c)): the lienor's name, and the contractor as the first
  // copy (§ 713.06(2)(a) requires it from a sub-subcontractor or a supplier to a subcontractor).
  prefill.lienorName = claimant;
  if (prefill.directContractor) prefill.copiesTo = prefill.directContractor;
  // Texas' notices of claim (§§ 53.056(a-2), 53.057(a-2)): the job, the claimant and the original
  // contractor. The amounts, the contact person and the address are the user's to type.
  prefill.noticeDate = ctx.now().toISOString().slice(0, 10);
  prefill.projectDescription = prefill.siteDescription;
  prefill.claimantName = claimant;
  if (p.gcName) prefill.originalContractor = p.gcName;
  // Arizona's preliminary twenty day notice (§ 33-992.01(D)): the person the claimant contracted
  // with, the GC by default (the user changes it for a lower tier), and the claimant's name.
  if (prefill.directContractor) prefill.contractedWith = prefill.directContractor;
  // Ohio's notice of furnishing (§ 1311.05(B)): the original contractor's address and the property.
  // The designee and the date first furnished come from the notice of commencement and the user.
  if (p.gcAddress) prefill.originalContractorAddress = p.gcAddress;
  prefill.propertyLocation = address || p.name;
  // Arizona's "____ County, Arizona" and Michigan's recording county, from the job.
  Object.assign(prefill, propertyPlacePrefill(p));
  prefill.estimate = formatCents(
    p.originalContractSumCents + (await approvedChangeCents(ctx, orgId, projectId)),
  );
  return {
    enabled: plan.lienWaivers,
    state,
    notices: state ? noticeForms(state).map(noticeDto) : [],
    states: [...NOTICE_STATES],
    prefill,
    ownerName: p.ownerName ?? null,
    ca:
      state === "CA"
        ? await caNoticeLog(ctx, orgId, projectId, p.caFirstFurnishedOn, {
            owner: p.ownerName ?? undefined,
            "direct-contractor": prefill.directContractor || undefined,
          })
        : null,
    fl:
      state === "FL"
        ? await flNoticeLog(ctx, orgId, projectId, {
            owner: p.ownerName ?? undefined,
            contractor: prefill.directContractor || undefined,
          })
        : null,
    tx:
      state === "TX"
        ? await txNoticeLog(ctx, orgId, projectId, {
            owner: p.ownerName ?? undefined,
            "original-contractor": prefill.directContractor || undefined,
          })
        : null,
  };
}

type SendRow = typeof lienNoticeSends.$inferSelect;

function sendDto(r: SendRow, firstFurnishedOn: string | null, fileCount = 0): CaNoticeSendDto {
  const t = firstFurnishedOn
    ? caNoticeTiming(firstFurnishedOn, { method: r.method, on: r.givenOn })
    : null;
  return {
    id: r.id,
    recipient: r.recipient,
    recipientNameAddress: r.recipientNameAddress,
    method: r.method,
    givenOn: r.givenOn,
    completeOn: caNoticeCompleteOn(r.method, r.givenOn),
    place: r.place,
    tracking: r.tracking,
    onTime: t?.onTime ?? null,
    coversWorkFrom: t?.coversWorkFrom ?? null,
    fileCount,
  };
}

async function loadSends(ctx: AppContext, orgId: string, projectId: string) {
  return ctx.db
    .select()
    .from(lienNoticeSends)
    .where(and(eq(lienNoticeSends.orgId, orgId), eq(lienNoticeSends.projectId, projectId)))
    .orderBy(asc(lienNoticeSends.givenOn), asc(lienNoticeSends.createdAt))
    .all();
}

/**
 * The recipients the reminder waits on: the owner and the direct contractor (§ 8200(a)(1)-(2)). The
 * lender is owed one only "if any", which PayApps cannot know, so it never holds the reminder open.
 */
export const CA_REMINDER_RECIPIENTS: readonly CaNoticeRecipient[] = ["owner", "direct-contractor"];

export function missingRecipients(sends: readonly { recipient: CaNoticeRecipient }[]) {
  const have = new Set(sends.map((s) => s.recipient));
  return CA_REMINDER_RECIPIENTS.filter((r) => !have.has(r));
}

async function caNoticeLog(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  firstFurnishedOn: string | null,
  recipientPrefill: CaNoticeLogDto["recipientPrefill"],
): Promise<CaNoticeLogDto> {
  const [rows, counts] = await Promise.all([
    loadSends(ctx, orgId, projectId),
    noticeFileCounts(ctx, orgId, projectId),
  ]);
  return {
    firstFurnishedOn,
    dueOn: firstFurnishedOn ? caNoticeDueOn(firstFurnishedOn) : null,
    sends: rows.map((r) => sendDto(r, firstFurnishedOn, counts.get(r.id) ?? 0)),
    missing: missingRecipients(rows),
    methods: CA_NOTICE_METHODS.map((id) => ({ id, label: CA_NOTICE_METHOD_LABELS[id] })),
    recipients: CA_NOTICE_RECIPIENTS.map((id) => ({ id, label: CA_NOTICE_RECIPIENT_LABELS[id] })),
    recipientPrefill,
  };
}

/** Set or clear the day the company first furnished work (the § 8204(a) start). */
export async function setCaFirstFurnished(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  firstFurnishedOn: string | null,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  if (firstFurnishedOn) {
    try {
      caNoticeDueOn(firstFurnishedOn);
    } catch {
      throw badRequest(`Not a date: ${firstFurnishedOn}`);
    }
  }
  await ctx.db
    .update(projects)
    .set({ caFirstFurnishedOn: firstFurnishedOn })
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)));
  return {
    firstFurnishedOn,
    /** For the job history: whether anything changed, and whether the job is the sample. */
    changed: (p.caFirstFurnishedOn ?? null) !== firstFurnishedOn,
    isSample: p.isSample,
  };
}

/** Record a California preliminary notice as given to one person. */
export async function recordCaNoticeSend(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  userId: string,
  input: CaNoticeSendBody,
): Promise<{ send: CaNoticeSendDto; isSample: boolean }> {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  try {
    caNoticeCompleteOn(input.method, input.givenOn);
  } catch {
    throw badRequest(`Not a date: ${input.givenOn}`);
  }
  const row: SendRow = {
    id: crypto.randomUUID(),
    orgId,
    projectId,
    recipient: input.recipient,
    recipientNameAddress: input.recipientNameAddress,
    method: input.method,
    givenOn: input.givenOn,
    place: input.place,
    tracking: input.tracking?.trim() || null,
    createdBy: userId,
    createdAt: ctx.now(),
  };
  await ctx.db.insert(lienNoticeSends).values(row);
  return { send: sendDto(row, p.caFirstFurnishedOn), isSample: p.isSample };
}

async function loadSend(ctx: AppContext, orgId: string, projectId: string, sendId: string) {
  const r = await ctx.db
    .select()
    .from(lienNoticeSends)
    .where(
      and(
        eq(lienNoticeSends.id, sendId),
        eq(lienNoticeSends.orgId, orgId),
        eq(lienNoticeSends.projectId, projectId),
      ),
    )
    .get();
  if (!r) throw notFound("Notice");
  return r;
}

export async function deleteCaNoticeSend(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
) {
  await assertLienWaivers(ctx, orgId);
  const [p, r] = await Promise.all([
    loadProject(ctx, orgId, projectId),
    loadSend(ctx, orgId, projectId, sendId),
  ]);
  // The files' objects first: their rows cascade with the record, and an object no row owns would
  // count against nothing and never be cleaned up.
  await purgeNoticeFiles(ctx, orgId, sendId);
  await ctx.db
    .delete(lienNoticeSends)
    .where(and(eq(lienNoticeSends.id, sendId), eq(lienNoticeSends.orgId, orgId)));
  return { send: r, isSample: p.isSample };
}

/** The § 8118 proof of notice declaration for one recorded notice. */
export async function caProofDocument(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
  declarant: string,
) {
  await assertLienWaivers(ctx, orgId);
  const [p, r, claimant] = await Promise.all([
    loadProject(ctx, orgId, projectId),
    loadSend(ctx, orgId, projectId, sendId),
    orgName(ctx, orgId),
  ]);
  // Read only after loadSend has checked the record is this org's and this job's.
  const filesKept = await noticeFilesKept(ctx, orgId, r.id);
  const document = caProofOfNotice({
    recipient: r.recipient,
    recipientNameAddress: r.recipientNameAddress,
    method: r.method,
    on: r.givenOn,
    place: r.place,
    tracking: r.tracking ?? undefined,
    declarant: declarant.trim() || claimant,
    claimant,
    siteDescription: [p.name, jobAddress(p)].filter(Boolean).join(", "),
    filesKept,
  });
  return { document, sample: p.isSample, recipient: r.recipient };
}

/** The filled notice, checked by the package; throws with every field problem at once. */
export async function renderProjectNotice(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  input: { state: string; formId: string; fields: Record<string, string> },
) {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  const state = parseState(input.state);
  const form = noticeById(state, input.formId);
  if (!form) throw badRequest(`No preliminary notice ${input.formId} for ${state}`);
  const r = renderNotice(form, input.fields);
  if (!r.ok) throw fieldErrors(r.errors);
  return { document: r.document, sample: p.isSample, state };
}
