// Customers: every company the shop has quoted, with its quote counts, win rate, open and won value,
// newest contact and saved bill-to/ship-to (shared/customers.ts does the grouping), and the saved
// address edited from that list without opening a quote.
//
// - Every query is scoped by orgId: one shop never sees another's customers.
// - An address is saved only under a company this shop has a quote for (404 otherwise), so the list
//   endpoint cannot be used to store arbitrary rows.
// - Logs carry the org and counts, never names or addresses.
import { readShipTos } from "@shared/customer-address";
import { type CustomersDto, customerList } from "@shared/customers";
import { customerKey } from "@shared/qbo-customer";
import { csvField } from "@shared/rate-card-import";
import { desc, eq } from "drizzle-orm";
import type { AppContext } from "../context";
import { customerAddresses, quotes } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";
import { saveCustomerAddress } from "./customer-addresses";

/** Newest quotes read for the list; older ones are left out and the page says so. */
export const MAX_CUSTOMER_QUOTES = 5_000;

const split = (text: string) => (text === "" ? [] : text.split("\n"));

export async function listCustomers(ctx: AppContext, orgId: string): Promise<CustomersDto> {
  const rows = await ctx.db
    .select({
      id: quotes.id,
      quoteNumber: quotes.quoteNumber,
      revNumber: quotes.revNumber,
      status: quotes.status,
      customerCompany: quotes.customerCompany,
      customerContact: quotes.customerContact,
      customerEmail: quotes.customerEmail,
      createdAt: quotes.createdAt,
      headlineTotalCents: quotes.headlineTotalCents,
      wonAmountCents: quotes.wonAmountCents,
    })
    .from(quotes)
    .where(eq(quotes.orgId, orgId))
    .orderBy(desc(quotes.createdAt), desc(quotes.quoteNumber))
    .limit(MAX_CUSTOMER_QUOTES + 1)
    .all();
  const truncated = rows.length > MAX_CUSTOMER_QUOTES;
  const addresses = await ctx.db
    .select({
      customerKey: customerAddresses.customerKey,
      billTo: customerAddresses.billTo,
      shipTo: customerAddresses.shipTo,
    })
    .from(customerAddresses)
    .where(eq(customerAddresses.orgId, orgId))
    .all();
  const customers = customerList(
    rows.slice(0, MAX_CUSTOMER_QUOTES).map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    addresses.map((a) => ({
      customerKey: a.customerKey,
      billTo: split(a.billTo),
      shipTos: readShipTos(a.shipTo),
    })),
  );
  return { customers, truncated };
}

/** Save the address of a customer this shop has quoted, named as any of its quotes spells it. */
export async function saveListedCustomerAddress(
  ctx: AppContext,
  orgId: string,
  userId: string | null,
  input: { company: string; billTo: string; shipTo: string },
) {
  const key = customerKey(input.company);
  if (!key) throw badRequest("Name the customer");
  // Compared as customerKey does (spaces collapsed, case folded); one row per spelling.
  const spellings = await ctx.db
    .select({ company: quotes.customerCompany })
    .from(quotes)
    .where(eq(quotes.orgId, orgId))
    .groupBy(quotes.customerCompany)
    .all();
  const company = spellings.find((r) => customerKey(r.company) === key)?.company;
  if (!company) throw notFound("Customer");
  return saveCustomerAddress(ctx, orgId, company, userId, input);
}

const CSV_HEADER = [
  "Customer",
  "Contact",
  "Email",
  "Quotes",
  "Drafts",
  "Open",
  "Won",
  "Lost",
  "Expired",
  "Win rate %",
  "Open value",
  "Won value",
  "First quote",
  "Last quote",
  "Bill to",
  "Ship to",
];

const amount = (cents: number) => (cents / 100).toFixed(2);

/** The list as CSV for a spreadsheet or CRM import; address lines joined with ", ", ship-tos with "; ". */
export function customersCsv(dto: CustomersDto): string {
  const rows = dto.customers.map((c) =>
    [
      c.company,
      c.contact ?? "",
      c.email ?? "",
      String(c.quotes),
      String(c.drafts),
      String(c.open),
      String(c.won),
      String(c.lost),
      String(c.expired),
      c.winRate === null ? "" : String(Math.round(c.winRate * 100)),
      amount(c.openCents),
      amount(c.wonCents),
      c.firstQuoteAt.slice(0, 10),
      c.lastQuoteAt.slice(0, 10),
      c.billTo.join(", "),
      c.shipTos.map((lines) => lines.join(", ")).join("; "),
    ]
      .map(csvField)
      .join(","),
  );
  return `${[CSV_HEADER.join(","), ...rows].join("\r\n")}\r\n`;
}
