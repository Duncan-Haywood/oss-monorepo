// Signing a T&M ticket through an emailed link (docs/TM-TICKETS.md, "Signing by email link").
// When the GC's superintendent has left the site, an editor sends them a link; they open it on
// their phone, read the work and quantities (never the prices) and sign with a finger.
//
// Rules:
//  - the link carries 32 random bytes; only their SHA-256 is stored, so the database cannot sign;
//  - one pending request per ticket (a new one cancels the old), 14 days to sign, used once;
//  - the link signs only the ticket as it was sent: a change to the date, work, location or any
//    quantity after sending (signedFactsKey) closes it, as does signing on the device, a change
//    order, or the editor withdrawing it;
//  - a drawn signature is required, with the name, an optional title and the signer's own date,
//    checked like a signature on the device (services/payapps/tm-tickets.ts, writeSignature);
//  - the ticket records the address the link went to and when it was signed, for the PDF;
//  - emails are throttled per company (30 an hour) and per ticket (5 a day), so a company account
//    cannot be used to mail strangers in bulk; the sample job sends none;
//  - once signed, the signer is emailed their own copy: the ticket's PDF as they saw it (work and
//    quantities, no prices, no notes), which the link also downloads for as long as it shows;
//  - logs carry ids only, never an address.
import type { TmRemoteSignBody, TmSignRequestBody } from "@shared/api/schemas";
import type { TmRemoteSignDto, TmTicketDto } from "@shared/api/types";
import { priceTicket, signedFactsKey, tmLabel } from "@shared/tm-tickets";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { tmSignRequests, type tmTickets, user } from "../../db/schema";
import { AppError, badRequest, conflict, notFound, tooManyRequests } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { isSafeEmailAddress } from "../../ports/email";
import type { Tenant } from "../../types";
import { allowSend, type RenderedEmail, render } from "../auth/emails";
import { tmTicketFileName, tmTicketPdf } from "../export/tm-ticket-export";
import { getProjectRow } from "./bundle";
import {
  contractor,
  getTmTicket,
  getTmTicketRow,
  loadTmTicketDocument,
  tmLatestDate,
  writeSignature,
} from "./tm-tickets";

export const SIGN_REQUEST_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const SIGN_REQUEST_THROTTLE = {
  org: { limit: 30, windowMs: 60 * 60 * 1000 },
  ticket: { limit: 5, windowMs: 24 * 60 * 60 * 1000 },
};

const appUrl = (ctx: AppContext) => ctx.env.APP_URL.replace(/\/+$/, "");
export const signLink = (ctx: AppContext, token: string) => `${appUrl(ctx)}/sign/tm/${token}`;

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Hex SHA-256 of a link token; anything that is not a token's shape hashes to nothing found. */
export async function tokenHash(token: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const shortText = (s: string, max: number) => {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
};

export function signRequestEmail(opts: {
  signerName: string;
  senderName: string | null;
  contractorName: string;
  projectName: string;
  gcName: string;
  ticketNumber: number;
  workDate: string;
  description: string;
  manHours: number;
  link: string;
  days: number;
}): RenderedEmail {
  const who = opts.senderName?.trim()
    ? `${opts.senderName.trim()} at ${opts.contractorName}`
    : opts.contractorName;
  const label = tmLabel(opts.ticketNumber);
  return render({
    subject: `Please sign ${label} for ${opts.projectName} (${opts.contractorName})`,
    greetingName: opts.signerName,
    paragraphs: [
      `${who} asks you to sign ${label}, extra work on ${opts.projectName} on ${opts.workDate}, for ${opts.gcName}.`,
      `The work: ${shortText(opts.description, 240)} (${opts.manHours} man-hours of labor, plus any material and equipment listed on the ticket).`,
      "The link opens the ticket's work and quantities, without prices. If they are right, sign with your finger or mouse; if not, don't sign, and tell the contractor what is wrong.",
    ],
    action: { label: `Review and sign ${label}`, url: opts.link },
    footer: `The link works once and expires in ${opts.days} days. PayApps sends this on ${opts.contractorName}'s behalf; if you don't know them, you can ignore this email.`,
  });
}

export function ticketSignedEmail(opts: {
  senderName: string | null;
  signerName: string;
  signerEmail: string;
  projectName: string;
  ticketNumber: number;
  url: string;
}): RenderedEmail {
  const label = tmLabel(opts.ticketNumber);
  return render({
    subject: `${label} on ${opts.projectName} was signed`,
    greetingName: opts.senderName ?? "",
    paragraphs: [
      `${opts.signerName} signed ${label} on ${opts.projectName} through the link sent to ${opts.signerEmail}.`,
      "Its work and quantities are now locked. Price it and put it on a change order from the job's T&M tickets.",
    ],
    action: { label: "Open the T&M tickets", url: opts.url },
    footer: "You get this because you sent the signature request.",
  });
}

export function signerCopyEmail(opts: {
  signerName: string;
  contractorName: string;
  projectName: string;
  ticketNumber: number;
  signedOn: string;
  link: string;
}): RenderedEmail {
  const label = tmLabel(opts.ticketNumber);
  return render({
    subject: `Your signed copy of ${label} for ${opts.projectName} (${opts.contractorName})`,
    greetingName: opts.signerName,
    paragraphs: [
      `You signed ${label} on ${opts.projectName} for ${opts.contractorName}, dated ${opts.signedOn}. The attached PDF is your copy: the work and quantities you signed for, with your signature and the time it was signed.`,
      "It shows no prices: the contractor prices the ticket and bills it on a change order, which comes to your company separately.",
    ],
    action: { label: `View ${label} again`, url: opts.link },
    footer: `PayApps sends this on ${opts.contractorName}'s behalf because you signed through a link they sent. Keep it with the job's records.`,
  });
}

/**
 * The signer's copy of the ticket as a PDF: what the link showed them (the field copy, no prices)
 * and the signature, without the contractor's notes, which the link never shows.
 */
export async function signerCopyPdf(
  ctx: AppContext,
  r: Pick<RequestRow, "orgId" | "projectId" | "ticketId">,
): Promise<{ bytes: Uint8Array; filename: string }> {
  const doc = await loadTmTicketDocument(
    ctx,
    r.orgId,
    r.projectId,
    { ticketId: r.ticketId },
    false,
  );
  const copy = { ...doc, tickets: doc.tickets.map((t) => ({ ...t, notes: null })) };
  return { bytes: tmTicketPdf(copy), filename: tmTicketFileName(copy) };
}

/** Emails the representative a link to sign one unsigned ticket; cancels any earlier link. */
export async function createSignRequest(
  ctx: AppContext,
  tenant: Tenant,
  projectId: string,
  ticketId: string,
  input: TmSignRequestBody,
): Promise<TmTicketDto> {
  const project = await getProjectRow(ctx, tenant.orgId, projectId);
  if (project.isSample) throw badRequest("The sample job sends no email: try it on a real job");
  const row = await getTmTicketRow(ctx, tenant.orgId, projectId, ticketId);
  const label = tmLabel(row.number);
  if (row.changeOrderId) throw conflict(`${label} is already on a change order`);
  if (row.signedName && row.signedOn) throw conflict(`${label} is already signed`);
  const email = input.signerEmail.trim().toLowerCase();
  if (!isSafeEmailAddress(email)) throw badRequest("Enter one plain email address");

  const { org, ticket } = SIGN_REQUEST_THROTTLE;
  if (!(await allowSend(ctx, `tm-sign:${tenant.orgId}`, org.limit, org.windowMs))) {
    ctx.logger.warn("tm_sign_request.throttled", { orgId: tenant.orgId });
    throw tooManyRequests(
      `A company can send ${org.limit} signature requests an hour. Try again later.`,
    );
  }
  if (!(await allowSend(ctx, `tm-sign-ticket:${ticketId}`, ticket.limit, ticket.windowMs))) {
    throw tooManyRequests(
      `${label} has had ${ticket.limit} signature requests today. Try again tomorrow.`,
    );
  }

  const token = newToken();
  const now = ctx.now();
  const id = newId("tsr");
  const expiresAt = new Date(now.getTime() + SIGN_REQUEST_TTL_MS);
  await ctx.db.batch([
    ctx.db
      .update(tmSignRequests)
      .set({ status: "canceled" })
      .where(
        and(
          eq(tmSignRequests.orgId, tenant.orgId),
          eq(tmSignRequests.ticketId, ticketId),
          eq(tmSignRequests.status, "pending"),
        ),
      ),
    ctx.db.insert(tmSignRequests).values({
      id,
      orgId: tenant.orgId,
      projectId,
      ticketId,
      tokenHash: await tokenHash(token),
      signerName: input.signerName.trim(),
      signerEmail: email,
      status: "pending",
      factsKey: signedFactsKey(row),
      expiresAt,
      sentBy: tenant.userId,
      createdAt: now,
    }),
  ]);

  const [company, sender] = await Promise.all([
    contractor(ctx, tenant.orgId),
    ctx.db
      .select({ name: user.name, email: user.email })
      .from(user)
      .where(eq(user.id, tenant.userId))
      .get(),
  ]);
  try {
    const msg = signRequestEmail({
      signerName: input.signerName.trim(),
      senderName: sender?.name ?? null,
      contractorName: company.name,
      projectName: project.name,
      gcName: project.gcName,
      ticketNumber: row.number,
      workDate: row.workDate,
      description: row.description,
      manHours: priceTicket(row).manHours,
      link: signLink(ctx, token),
      days: Math.round(SIGN_REQUEST_TTL_MS / 86_400_000),
    });
    const replyTo = sender?.email && isSafeEmailAddress(sender.email) ? sender.email : undefined;
    await ctx.email.send({ to: [email], ...msg, ...(replyTo ? { replyTo } : {}) });
    if (ctx.email.delivers) {
      await ctx.db.update(tmSignRequests).set({ emailSent: true }).where(eq(tmSignRequests.id, id));
    }
  } catch (e) {
    // The request stands (the editor can resend); the page says the email did not go.
    ctx.logger.warn("tm_sign_request.email_failed", { requestId: id, error: String(e) });
  }
  ctx.logger.info("tm_sign_request.created", { orgId: tenant.orgId, requestId: id });
  return getTmTicket(ctx, tenant.orgId, projectId, ticketId);
}

/** Withdraws the ticket's pending link; false when there was none. */
export async function cancelSignRequest(
  ctx: AppContext,
  tenant: Tenant,
  projectId: string,
  ticketId: string,
): Promise<{ canceled: { signerName: string; signerEmail: string } | null; ticket: TmTicketDto }> {
  await getTmTicketRow(ctx, tenant.orgId, projectId, ticketId);
  const done = await ctx.db
    .update(tmSignRequests)
    .set({ status: "canceled" })
    .where(
      and(
        eq(tmSignRequests.orgId, tenant.orgId),
        eq(tmSignRequests.projectId, projectId),
        eq(tmSignRequests.ticketId, ticketId),
        eq(tmSignRequests.status, "pending"),
      ),
    )
    .returning({ signerName: tmSignRequests.signerName, signerEmail: tmSignRequests.signerEmail });
  return {
    canceled: done[0] ?? null,
    ticket: await getTmTicket(ctx, tenant.orgId, projectId, ticketId),
  };
}

type RequestRow = typeof tmSignRequests.$inferSelect;
type TicketRow = typeof tmTickets.$inferSelect;

async function findRequest(ctx: AppContext, token: string): Promise<RequestRow> {
  if (!TOKEN_RE.test(token)) throw notFound("Signature link");
  const r = await ctx.db
    .select()
    .from(tmSignRequests)
    .where(eq(tmSignRequests.tokenHash, await tokenHash(token)))
    .get();
  if (!r) throw notFound("Signature link");
  return r;
}

function stateOf(ctx: AppContext, r: RequestRow, t: TicketRow): TmRemoteSignDto["state"] {
  if (r.status === "signed") return "signed";
  if (r.status === "canceled") return "canceled";
  if (r.expiresAt.getTime() <= ctx.now().getTime()) return "expired";
  if (t.changeOrderId || (t.signedName && t.signedOn)) return "closed";
  if (signedFactsKey(t) !== r.factsKey) return "changed";
  return "open";
}

async function view(ctx: AppContext, r: RequestRow, t: TicketRow): Promise<TmRemoteSignDto> {
  const [company, project] = await Promise.all([
    contractor(ctx, r.orgId),
    getProjectRow(ctx, r.orgId, r.projectId),
  ]);
  const state = stateOf(ctx, r, t);
  return {
    state,
    contractorName: company.name,
    projectName: project.name,
    gcName: project.gcName,
    signerName: r.signerName,
    ticket: {
      number: t.number,
      workDate: t.workDate,
      description: t.description,
      location: t.location,
      directedBy: t.directedBy,
      reference: t.reference,
      labor: t.labor.map((l) => ({ trade: l.trade, workers: l.workers, hoursEach: l.hoursEach })),
      material: t.material.map((l) => ({
        description: l.description,
        quantity: l.quantity,
        unit: l.unit,
      })),
      equipment: t.equipment.map((l) => ({ description: l.description, hours: l.hours })),
      manHours: priceTicket(t).manHours,
    },
    signed:
      state === "signed" && t.signedName && t.signedOn
        ? { name: t.signedName, title: t.signedTitle, on: t.signedOn }
        : null,
    expiresAt: r.expiresAt.toISOString(),
    latestDate: tmLatestDate(ctx),
  };
}

/** The signed copy through the link; only once it has signed there (409 before). */
export async function remoteSignedCopy(
  ctx: AppContext,
  token: string,
): Promise<{ bytes: Uint8Array; filename: string }> {
  const r = await findRequest(ctx, token);
  if (r.status !== "signed") {
    throw new AppError(409, "not_signed", "The ticket has not been signed through this link");
  }
  const t = await getTmTicketRow(ctx, r.orgId, r.projectId, r.ticketId);
  // Unsigned on the contractor's side since: there is no signed copy to give.
  if (!t.signedName || !t.signedOn) {
    throw new AppError(409, "not_signed", "The contractor took this signature off the ticket");
  }
  return signerCopyPdf(ctx, r);
}

/** What the link shows; reading it changes nothing (mail scanners open links). */
export async function remoteSignView(ctx: AppContext, token: string): Promise<TmRemoteSignDto> {
  const r = await findRequest(ctx, token);
  const t = await getTmTicketRow(ctx, r.orgId, r.projectId, r.ticketId);
  return view(ctx, r, t);
}

const CLOSED_MESSAGES: Record<Exclude<TmRemoteSignDto["state"], "open">, string> = {
  signed: "This ticket was already signed through this link",
  canceled: "The contractor withdrew this link: ask them for a new one",
  expired: "This link has expired: ask the contractor for a new one",
  closed: "This ticket was already signed or billed, so this link no longer signs it",
  changed:
    "The ticket's work or quantities changed after this link was sent: ask the contractor for a new link",
};

/** Signs the ticket through the link: once, and only the ticket as it was sent. */
export async function remoteSign(
  ctx: AppContext,
  token: string,
  input: TmRemoteSignBody,
): Promise<{
  view: TmRemoteSignDto;
  request: RequestRow;
  before: TmTicketDto;
  after: TmTicketDto;
}> {
  const r = await findRequest(ctx, token);
  const row = await getTmTicketRow(ctx, r.orgId, r.projectId, r.ticketId);
  const state = stateOf(ctx, r, row);
  if (state !== "open") {
    throw new AppError(
      state === "expired" || state === "canceled" ? 410 : 409,
      "closed",
      CLOSED_MESSAGES[state],
    );
  }
  const before = await getTmTicket(ctx, r.orgId, r.projectId, r.ticketId);
  const now = ctx.now();
  // Claim the request first, so two submits of the same link sign once.
  const claimed = await ctx.db
    .update(tmSignRequests)
    .set({ status: "signed", signedAt: now })
    .where(and(eq(tmSignRequests.id, r.id), eq(tmSignRequests.status, "pending")))
    .returning({ id: tmSignRequests.id });
  if (claimed.length === 0) throw conflict(CLOSED_MESSAGES.signed);
  try {
    await writeSignature(
      ctx,
      row,
      {
        signedName: input.signedName,
        signedTitle: input.signedTitle ?? null,
        signedOn: input.signedOn,
        signatureJpeg: input.signatureJpeg,
      },
      { updatedBy: null, remote: { email: r.signerEmail, at: now } },
    );
  } catch (e) {
    // A refused signature (a bad date or image) leaves the link open to try again.
    await ctx.db
      .update(tmSignRequests)
      .set({ status: "pending", signedAt: null })
      .where(eq(tmSignRequests.id, r.id));
    throw e;
  }
  ctx.logger.info("tm_sign_request.signed", { orgId: r.orgId, requestId: r.id });
  const after = await getTmTicket(ctx, r.orgId, r.projectId, r.ticketId);
  const signedRow = await getTmTicketRow(ctx, r.orgId, r.projectId, r.ticketId);
  const request = { ...r, status: "signed" as const, signedAt: now };

  // The signer's own copy, with the PDF (best effort; the link downloads it too).
  try {
    const [company, project, copy] = await Promise.all([
      contractor(ctx, r.orgId),
      getProjectRow(ctx, r.orgId, r.projectId),
      signerCopyPdf(ctx, r),
    ]);
    await ctx.email.send({
      to: [r.signerEmail],
      ...signerCopyEmail({
        signerName: input.signedName.trim(),
        contractorName: company.name,
        projectName: project.name,
        ticketNumber: row.number,
        signedOn: input.signedOn,
        link: signLink(ctx, token),
      }),
      attachments: [{ filename: copy.filename, type: "application/pdf", content: copy.bytes }],
    });
  } catch (e) {
    ctx.logger.warn("tm_sign_request.copy_email_failed", { requestId: r.id, error: String(e) });
  }

  // Tell whoever sent the link (best effort; the signature stands either way).
  if (r.sentBy) {
    try {
      const sender = await ctx.db
        .select({ name: user.name, email: user.email })
        .from(user)
        .where(eq(user.id, r.sentBy))
        .get();
      if (sender?.email && isSafeEmailAddress(sender.email)) {
        const project = await getProjectRow(ctx, r.orgId, r.projectId);
        await ctx.email.send({
          to: [sender.email],
          ...ticketSignedEmail({
            senderName: sender.name,
            signerName: input.signedName.trim(),
            signerEmail: r.signerEmail,
            projectName: project.name,
            ticketNumber: row.number,
            url: `${appUrl(ctx)}/orgs/${encodeURIComponent(r.orgId)}/projects/${encodeURIComponent(r.projectId)}/tm-tickets`,
          }),
        });
      }
    } catch (e) {
      ctx.logger.warn("tm_sign_request.signed_email_failed", { requestId: r.id, error: String(e) });
    }
  }
  return { view: await view(ctx, request, signedRow), request, before, after };
}
