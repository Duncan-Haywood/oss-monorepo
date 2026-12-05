// Job traveler for a won quote (GET /quotes/:id/traveler.pdf). The quantity per line is the one on
// the purchase order (`qty.<lineId>`), else the break the customer picked when accepting online (a
// part they did not order is left off), else the line's only quantity break; a line quoted at several
// breaks with none of these is refused with its part number, never guessed. Names come from each
// line's price-time snapshot first, then today's rate card. Scoped by orgId through getQuote.
import { quoteFileLabel } from "@shared/quote-label";
import { shopDay } from "@shared/time-zone";
import {
  isValidOrderQuantity,
  mergeNames,
  planQuantities,
  type TravelerNames,
  travelerLine,
} from "@shared/traveler";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { quoteResponses } from "../../db/schema";
import { badRequest, conflict } from "../../lib/errors";
import { getRateCardDto } from "../ratecard";
import { getQuote } from "./index";
import { renderTravelerPdf } from "./traveler-pdf";

/**
 * The link a traveler operation's QR code opens: the signed-in page that marks the part's job done
 * through that operation (client route /app/:orgId/quotes/:quoteId/op/:lineId/:n, n = 1 for Op 10).
 * About 130 bytes on the production host, a version 8 code at level M.
 */
export const opDoneUrl = (
  env: { APP_URL: string },
  orgId: string,
  quoteId: string,
  lineId: string,
  opsDone: number,
) =>
  `${env.APP_URL.replace(/\/+$/, "")}/app/${encodeURIComponent(orgId)}/quotes/${encodeURIComponent(quoteId)}/op/${encodeURIComponent(lineId)}/${opsDone}`;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A real YYYY-MM-DD day: 2026-02-30 is refused, not rolled over to March, and so is a year before
 * 1900 (a two-digit typo: a browser date box keeps "26" as 0026, and 0202 would print as is).
 */
export function isCalendarDay(v: string): boolean {
  if (!ISO_DAY.test(v) || v < "1900") return false;
  const y = Number(v.slice(0, 4));
  const m = Number(v.slice(5, 7));
  const d = Number(v.slice(8, 10));
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export interface TravelerQuery {
  /** Requested due date, YYYY-MM-DD; printed as given. */
  due?: string;
  /** Quantity to make per line id. */
  quantities: Record<string, number>;
  /** `qr=0`: leave out the code beside each operation (they are printed by default). */
  noQr?: boolean;
}

/** Read `due` and `qty.<lineId>` from the query string; bad values are a 400, not a default. */
export function parseTravelerQuery(query: Record<string, string>): TravelerQuery {
  const out: TravelerQuery = { quantities: {} };
  for (const [k, v] of Object.entries(query)) {
    if (k === "due") {
      if (v === "") continue;
      if (!isCalendarDay(v)) {
        throw badRequest("The due date must be YYYY-MM-DD");
      }
      out.due = v;
    } else if (k === "qr") {
      if (v !== "0" && v !== "1") throw badRequest("qr must be 0 or 1");
      if (v === "0") out.noQr = true;
    } else if (k.startsWith("qty.")) {
      if (v === "") continue;
      const n = Number(v);
      if (!/^\d+$/.test(v) || !isValidOrderQuantity(n)) {
        throw badRequest("Each quantity must be a whole number from 1 to 1,000,000");
      }
      out.quantities[k.slice(4)] = n;
    }
  }
  return out;
}

export async function travelerPdf(
  ctx: AppContext,
  orgId: string,
  quoteId: string,
  query: TravelerQuery,
) {
  const q = await getQuote(ctx, orgId, quoteId);
  if (q.status !== "won")
    throw conflict("A traveler is printed for a won quote: record the win first");
  if (q.lines.length === 0) throw conflict("This quote has no parts");
  for (const id of Object.keys(query.quantities)) {
    if (!q.lines.some((l) => l.id === id))
      throw badRequest("A quantity names a line not on this quote");
  }
  const card = await getRateCardDto(ctx, orgId);
  const current: TravelerNames = {
    machines: card.machines,
    materials: card.materials,
    finishingOps: card.finishingOps,
  };
  const response = await ctx.db
    .select({ decision: quoteResponses.decision, choices: quoteResponses.choices })
    .from(quoteResponses)
    .where(and(eq(quoteResponses.orgId, orgId), eq(quoteResponses.quoteId, quoteId)))
    .get();
  const accepted = response?.decision === "accepted" ? response.choices : null;
  const { plan, missing } = planQuantities(q.lines, query.quantities, accepted);
  if (missing.length > 0) {
    throw badRequest(
      `Enter the quantity ordered for ${missing.join(", ")}: quoted at more than one quantity`,
      { lines: missing },
    );
  }
  if (plan.length === 0) throw conflict("No part on this quote was ordered");
  const lines = plan.map((p) =>
    travelerLine(p.line, p.quantity, mergeNames(p.line.snapshot, current)),
  );
  const bytes = renderTravelerPdf(
    card.settings,
    {
      quoteNumber: q.quoteNumber,
      revNumber: q.revNumber,
      customerCompany: q.customerCompany,
      poNumber: q.poNumber,
      workOrderNumber: q.workOrderNumber,
      dueDate: query.due ?? null,
      printedOn: shopDay(ctx.now(), card.settings.timeZone),
    },
    lines,
    query.noQr
      ? undefined
      : (lineId, opsDone) => opDoneUrl(ctx.env, orgId, quoteId, lineId, opsDone),
  );
  return { bytes, label: `${quoteFileLabel(q.quoteNumber, q.revNumber)} traveler` };
}
