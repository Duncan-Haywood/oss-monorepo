// P&L by platform and month, the stock report, the Schedule C worksheet (JSON, CSV and PDF downloads), the
// row-by-row sales ledger behind them (CSV download), the same rows as QuickBooks Online journal entries, the year-end records behind three worksheet figures
// (closing inventory, mileage log, expenses; CSV downloads) and a Form 1099-K checked against the books.
import { csvCell, toCsv } from "@shared/csv";
import {
  type ExpenseCategory,
  PLATFORM_LABELS,
  PLATFORMS,
  type Platform,
  ROLE_RANK,
  type SaleChannel,
} from "@shared/enums";
import { estimate, FILINGS } from "@shared/estimated-tax";
import { reconcile1099k } from "@shared/reconcile-1099k";
import { reconcilePayouts } from "@shared/reconcile-payouts";
import { salesTaxCsvRows, sellerSalesTaxRows } from "@shared/sales-tax";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { organization } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { validate } from "../../lib/validate";
import { zip } from "../../lib/zip";
import { requireRole } from "../../middleware/tenant";
import {
  deleteCaEstimateSettings,
  getCaEstimateSettings,
  putCaEstimateSettings,
} from "../../services/books/ca-estimate-settings";
import {
  calendarFeedStatus,
  deleteCalendarFeed,
  resetCalendarFeed,
} from "../../services/books/estimate-calendar";
import { getReminderSetting, setReminder } from "../../services/books/estimate-reminders";
import {
  deleteEstimateSettings,
  getEstimateSettings,
  putEstimateSettings,
} from "../../services/books/estimate-settings";
import { f8829Text } from "../../services/books/form-8829";
import {
  buildJournal,
  DEFAULT_JOURNAL_ACCOUNTS,
  JOURNAL_ACCOUNT_KEYS,
  type JournalAccounts,
  journalCsvRows,
} from "../../services/books/journal";
import { ledgerCsvRows } from "../../services/books/ledger";
import {
  buildPnlStatement,
  MAX_STATEMENT_MONTHS,
  monthsBetween,
  pnlStatementCsv,
  pnlStatementPdf,
} from "../../services/books/pnl-statement";
import {
  purchaseReceiptZipName,
  yearPurchaseReceipts,
} from "../../services/books/purchase-receipts";
import type { Form8995Figures } from "../../services/books/qbi-carryforward";
import { receiptBytes, receiptZipName, yearReceipts } from "../../services/books/receipts";
import type { ScWorksheet } from "../../services/books/schedule-c";
import {
  deleteFiledInventory,
  deleteHomeOffice,
  deleteStartupCosts,
  deleteVehicle,
  getFiledInventory,
  getHomeOffice,
  getStartupCosts,
  getVehicle,
  listVehicles,
  pnlReport,
  pricingReport,
  profitToDateByPeriod,
  putFiledInventory,
  putHomeOffice,
  putStartupCosts,
  putVehicle,
  qbiCarryIn,
  salesLedger,
  scheduleCWorksheet,
  stockReport,
  yearEndExpenses,
  yearEndInventory,
  yearEndTrips,
} from "../../services/books/service";
import {
  MAX_VEHICLES,
  PART_IV_STATEMENT_RULE,
  type PartIV,
  type VehiclePartIV,
  vehicleLabel,
} from "../../services/books/vehicle";
import { mileageNote, scheduleCPdf } from "../../services/books/worksheet-pdf";
import {
  type CsvRow,
  closingInventoryList,
  expenseList,
  mileageLog,
  yearEndPackageFiles,
  yearEndReadme,
} from "../../services/books/year-end";
import { ImportFormatError } from "../../services/importers/parse";
import { parseStatement } from "../../services/importers/statement";
import type { AppEnv } from "../../types";
import { MAX_IMPORT_BYTES } from "./imports";
import { isoDate } from "./schemas";

const routes = new Hono<AppEnv>();

/**
 * Whether the member may read the taxpayer's saved figures (wages, typed QBI carry-ins), which are owner and
 * admin only (the estimated-tax settings routes below). Anything worked out from them is too.
 */
const saved = (c: { var: AppEnv["Variables"] }) => ({
  savedFigures: ROLE_RANK[c.var.tenant.role] >= ROLE_RANK.admin,
});

routes.get("/pnl", validate("query", z.object({ from: isoDate, to: isoDate })), async (c) => {
  const { from, to } = c.req.valid("query");
  if (from > to) throw badRequest("from must be on or before to");
  return c.json(await pnlReport(c.var.ctx, c.var.tenant.orgId, from, to));
});

// The same figures as a profit and loss statement by month (services/books/pnl-statement.ts), for a lender, a
// landlord or a preparer: CSV for a spreadsheet, PDF to send. At most five years of month columns.
async function pnlStatementFor(c: { var: AppEnv["Variables"] }, from: string, to: string) {
  if (from > to) throw badRequest("from must be on or before to");
  if (monthsBetween(from, to).length > MAX_STATEMENT_MONTHS)
    throw badRequest(
      `pick a range of at most ${MAX_STATEMENT_MONTHS / 12} years for the statement`,
    );
  const [report, name] = await Promise.all([
    pnlReport(c.var.ctx, c.var.tenant.orgId, from, to),
    shopName(c),
  ]);
  return { statement: buildPnlStatement(report), name };
}

routes.get(
  "/pnl-statement.csv",
  validate("query", z.object({ from: isoDate, to: isoDate })),
  async (c) => {
    const { from, to } = c.req.valid("query");
    const { statement, name } = await pnlStatementFor(c, from, to);
    return new Response(pnlStatementCsv(statement, name), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename=${csvCell(`profit-and-loss-${from}-to-${to}.csv`)}`,
      },
    });
  },
);

routes.get(
  "/pnl-statement.pdf",
  validate("query", z.object({ from: isoDate, to: isoDate })),
  async (c) => {
    const { from, to } = c.req.valid("query");
    const { statement, name } = await pnlStatementFor(c, from, to);
    return new Response(pnlStatementPdf(statement, name), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename=${csvCell(`profit-and-loss-${from}-to-${to}.pdf`)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  },
);

routes.get(
  "/stock",
  validate("query", z.object({ asOf: isoDate, from: isoDate, to: isoDate })),
  async (c) => {
    const { asOf, from, to } = c.req.valid("query");
    if (from > to) throw badRequest("from must be on or before to");
    if (to > asOf) throw badRequest("to must be on or before asOf");
    return c.json(await stockReport(c.var.ctx, c.var.tenant.orgId, asOf, from, to));
  },
);

routes.get("/pricing", validate("query", z.object({ from: isoDate, to: isoDate })), async (c) => {
  const { from, to } = c.req.valid("query");
  if (from > to) throw badRequest("from must be on or before to");
  return c.json(await pricingReport(c.var.ctx, c.var.tenant.orgId, from, to));
});

routes.get(
  "/sales-ledger.csv",
  validate("query", z.object({ from: isoDate, to: isoDate })),
  async (c) => {
    const { from, to } = c.req.valid("query");
    if (from > to) throw badRequest("from must be on or before to");
    const ledger = await salesLedger(c.var.ctx, c.var.tenant.orgId, from, to);
    const rows = ledgerCsvRows(ledger, (p) => PLATFORM_LABELS[p as Platform] ?? p);
    return new Response(toCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename=${csvCell(`sales-ledger-${from}-to-${to}.csv`)}`,
      },
    });
  },
);

// The sales tax the seller collected themselves (Square, PayPal, Venmo, their Shopify store, direct sales), by
// month and channel with quarter totals, for their own sales tax return (shared/sales-tax.ts). Tax a
// marketplace collected is not in it: the marketplace sent it.
routes.get(
  "/sales-tax.csv",
  validate("query", z.object({ from: isoDate, to: isoDate })),
  async (c) => {
    const { from, to } = c.req.valid("query");
    if (from > to) throw badRequest("from must be on or before to");
    const pnl = await pnlReport(c.var.ctx, c.var.tenant.orgId, from, to);
    const rows = salesTaxCsvRows(
      sellerSalesTaxRows(pnl.cells),
      (p) => PLATFORM_LABELS[p as SaleChannel] ?? p,
    );
    return new Response(toCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename=${csvCell(`sales-tax-collected-${from}-to-${to}.csv`)}`,
      },
    });
  },
);

// QuickBooks Online journal entries: one summary journal per platform per month (services/books/journal.ts).
// Account names default to DEFAULT_JOURNAL_ACCOUNTS; `account.<key>` overrides one (QuickBooks names are at
// most 100 characters; "Parent:Sub" picks a subaccount). `cogs=1` also posts cost of goods against inventory.
const accountName = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[^\p{Cc}]+$/u, "no control characters");
const journalQuery = z.object({
  from: isoDate,
  to: isoDate,
  cogs: z.enum(["0", "1"]).optional(),
  ...Object.fromEntries(JOURNAL_ACCOUNT_KEYS.map((k) => [`account.${k}`, accountName.optional()])),
});

routes.get("/quickbooks-journal.csv", validate("query", journalQuery), async (c) => {
  const q = c.req.valid("query") as z.infer<typeof journalQuery> &
    Record<string, string | undefined>;
  if (q.from > q.to) throw badRequest("from must be on or before to");
  const accounts = { ...DEFAULT_JOURNAL_ACCOUNTS } as JournalAccounts;
  for (const k of JOURNAL_ACCOUNT_KEYS) {
    const v = q[`account.${k}`];
    if (v) accounts[k] = v;
  }
  const ledger = await salesLedger(c.var.ctx, c.var.tenant.orgId, q.from, q.to);
  const journal = buildJournal(ledger, {
    accounts,
    includeCogs: q.cogs === "1",
    platformLabel: (p) => PLATFORM_LABELS[p as Platform] ?? p,
  });
  return new Response(toCsv(journalCsvRows(journal)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename=${csvCell(`quickbooks-journal-${q.from}-to-${q.to}.csv`)}`,
    },
  });
});

const scQuery = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  /** Cents per mile, e.g. 70 or 72.5 (the IRS standard mileage rate the seller looked up). */
  mileageRate: z.coerce.number().min(0).max(500).optional(),
});

// Business use of the home for one tax year (Schedule C line 30, simplified method), saved with the shop
// so the worksheet and its CSV carry it. Months are 1..12, each one with 15 or more days of business use.
const yearParam = z.object({ year: z.coerce.number().int().min(2000).max(2100) });
const cents8829 = z.number().int().min(0).max(1_000_000_000).default(0);
const homeOfficeBody = z
  .object({
    officeSqft: z.number().int().min(1).max(100_000),
    homeSqft: z.number().int().min(1).max(1_000_000).nullable().default(null),
    months: z.array(z.number().int().min(1).max(12)).min(1).max(12),
    /** Form 8829 (regular method) figures in cents; omitted or null = the simplified method. */
    regular: z
      .object({
        itemizes: z.boolean(),
        mortgageInterestCents: cents8829,
        realEstateTaxesCents: cents8829,
        insuranceCents: cents8829,
        rentCents: cents8829,
        repairsCents: cents8829,
        utilitiesCents: cents8829,
        otherCents: cents8829,
        directRepairsCents: cents8829,
        carryoverOperatingCents: cents8829,
        carryoverDepreciationCents: cents8829,
        depreciation: z
          .object({
            basisCents: z.number().int().min(0).max(10_000_000_000),
            landCents: z.number().int().min(0).max(10_000_000_000),
            firstUsed: z.string().regex(/^(19|20)\d{2}-(0[1-9]|1[0-2])$/, "Use YYYY-MM"),
          })
          .nullable()
          .default(null),
      })
      .nullable()
      .default(null),
  })
  .refine((b) => b.homeSqft == null || b.officeSqft <= b.homeSqft, {
    message: "The business area cannot be larger than the whole home",
    path: ["officeSqft"],
  })
  .refine((b) => b.regular == null || b.homeSqft != null, {
    message: "Form 8829 needs the whole home's square feet",
    path: ["homeSqft"],
  });

routes.get("/home-office/:year", validate("param", yearParam), async (c) => {
  const { year } = c.req.valid("param");
  return c.json({ year, homeOffice: await getHomeOffice(c.var.ctx, c.var.tenant.orgId, year) });
});

routes.put(
  "/home-office/:year",
  requireRole("editor"),
  validate("param", yearParam),
  validate("json", homeOfficeBody),
  async (c) => {
    const { year } = c.req.valid("param");
    const b = c.req.valid("json");
    await putHomeOffice(c.var.ctx, c.var.tenant.orgId, year, b);
    return c.json({ year, homeOffice: await getHomeOffice(c.var.ctx, c.var.tenant.orgId, year) });
  },
);

routes.delete(
  "/home-office/:year",
  requireRole("editor"),
  validate("param", yearParam),
  async (c) => {
    const { year } = c.req.valid("param");
    if (!(await deleteHomeOffice(c.var.ctx, c.var.tenant.orgId, year))) {
      throw notFound("Home office entry");
    }
    return c.json({ ok: true });
  },
);

// The vehicle behind line 9 for one tax year (Schedule C Part IV, services/books/vehicle.ts): line 43, the
// year's total and commuting miles (44b, 44c) and the yes/no answers 45 to 47b. Business miles (44a) stay
// the mileage log's. Every field may be left out (null) and filled in later.
const milesIn = z.number().finite().min(0).max(10_000_000).nullable().default(null);
const answer = z.boolean().nullable().default(null);
const vehicleBody = z
  .object({
    /** The seller's name for the vehicle ("2018 Transit"); blank = "Vehicle N". */
    name: z
      .string()
      .trim()
      .max(60)
      .nullish()
      .transform((n) => n || null),
    placedInService: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((d) => {
        const [y, m, day] = d.split("-").map(Number) as [number, number, number];
        const t = new Date(Date.UTC(y, m - 1, day));
        return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === day;
      }, "Not a calendar date")
      .nullable()
      .default(null),
    odometerStart: milesIn,
    odometerEnd: milesIn,
    totalMiles: milesIn,
    commuteMiles: milesIn,
    offDutyPersonalUse: answer,
    anotherVehicle: answer,
    evidence: answer,
    evidenceWritten: answer,
  })
  .refine(
    (b) => b.odometerStart == null || b.odometerEnd == null || b.odometerEnd >= b.odometerStart,
    {
      message: "The odometer at the end of the year cannot be lower than at the start",
      path: ["odometerEnd"],
    },
  );

// `?vehicle=N` (1 to MAX_VEHICLES, default 1) picks which of the year's vehicles; `vehicles` lists them all.
const vehicleQuery = z.object({
  vehicle: z.coerce.number().int().min(1).max(MAX_VEHICLES).default(1),
});

routes.get(
  "/vehicle/:year",
  validate("param", yearParam),
  validate("query", vehicleQuery),
  async (c) => {
    const { year } = c.req.valid("param");
    const { vehicle } = c.req.valid("query");
    const { ctx, tenant } = c.var;
    return c.json({
      year,
      vehicle: await getVehicle(ctx, tenant.orgId, year, vehicle),
      vehicles: await listVehicles(ctx, tenant.orgId, year),
    });
  },
);

routes.put(
  "/vehicle/:year",
  requireRole("editor"),
  validate("param", yearParam),
  validate("query", vehicleQuery),
  validate("json", vehicleBody),
  async (c) => {
    const { year } = c.req.valid("param");
    const { vehicle } = c.req.valid("query");
    const { ctx, tenant } = c.var;
    await putVehicle(ctx, tenant.orgId, year, c.req.valid("json"), vehicle);
    return c.json({
      year,
      vehicle: await getVehicle(ctx, tenant.orgId, year, vehicle),
      vehicles: await listVehicles(ctx, tenant.orgId, year),
    });
  },
);

routes.delete(
  "/vehicle/:year",
  requireRole("editor"),
  validate("param", yearParam),
  validate("query", vehicleQuery),
  async (c) => {
    const { year } = c.req.valid("param");
    const { vehicle } = c.req.valid("query");
    if (!(await deleteVehicle(c.var.ctx, c.var.tenant.orgId, year, vehicle))) {
      throw notFound("Vehicle entry");
    }
    return c.json({ ok: true });
  },
);

// Line 41 (inventory at end of year) as filed on the seller's return for one tax year. The next year's
// worksheet uses it as line 35 and checks it against the books. Dollars in, cents stored.
const filedInventoryBody = z.object({ closing: z.number().min(0).max(100_000_000) });

routes.get("/filed-inventory/:year", validate("param", yearParam), async (c) => {
  const { year } = c.req.valid("param");
  const cents = await getFiledInventory(c.var.ctx, c.var.tenant.orgId, year);
  return c.json({ year, closing: cents == null ? null : cents / 100 });
});

routes.put(
  "/filed-inventory/:year",
  requireRole("editor"),
  validate("param", yearParam),
  validate("json", filedInventoryBody),
  async (c) => {
    const { year } = c.req.valid("param");
    const cents = Math.round(c.req.valid("json").closing * 100);
    await putFiledInventory(c.var.ctx, c.var.tenant.orgId, year, cents);
    return c.json({ year, closing: cents / 100 });
  },
);

routes.delete(
  "/filed-inventory/:year",
  requireRole("editor"),
  validate("param", yearParam),
  async (c) => {
    const { year } = c.req.valid("param");
    if (!(await deleteFiledInventory(c.var.ctx, c.var.tenant.orgId, year))) {
      throw notFound("Filed inventory figure");
    }
    return c.json({ ok: true });
  },
);

// Business startup costs (section 195): one total paid before the business began, and the day it began. The
// worksheet deducts up to $5,000 that year and amortizes the rest over 180 months. Dollars in, cents stored.
const startupCostsBody = z.object({
  total: z.number().min(0).max(100_000_000),
  // isoDate, like every other date field: the old regex let 2026-02-31 through.
  began: isoDate,
});

routes.get("/startup-costs", async (c) => {
  const s = await getStartupCosts(c.var.ctx, c.var.tenant.orgId);
  return c.json(s ? { total: s.totalCents / 100, began: s.began } : { total: null, began: null });
});

routes.put(
  "/startup-costs",
  requireRole("editor"),
  validate("json", startupCostsBody),
  async (c) => {
    const { total, began } = c.req.valid("json");
    const cents = Math.round(total * 100);
    await putStartupCosts(c.var.ctx, c.var.tenant.orgId, cents, began);
    return c.json({ total: cents / 100, began });
  },
);

routes.delete("/startup-costs", requireRole("editor"), async (c) => {
  if (!(await deleteStartupCosts(c.var.ctx, c.var.tenant.orgId))) {
    throw notFound("Startup costs");
  }
  return c.json({ ok: true });
});

routes.get("/schedule-c", validate("query", scQuery), async (c) => {
  const q = c.req.valid("query");
  return c.json(
    await scheduleCWorksheet(
      c.var.ctx,
      c.var.tenant.orgId,
      q.year,
      q.mileageRate ?? null,
      saved(c),
    ),
  );
});

// Quarterly estimated tax (1040-ES) from the books: the year-to-date profit at each Form 2210 Schedule AI
// period end, then the regular and annualized installments. The seller's other figures (filing status,
// wages, withholding, last year's tax, payments sent) come in a POST body, not the URL, so request logs
// never hold them. This route stores nothing; the owner and admins can save them with the settings
// routes below.
const dollarsIn = z.number().finite().min(-1e9).max(1e9);
const etBody = z.object({
  year: z.number().int().min(2000).max(2100),
  /** The day the books are read to, the seller's own today (defaults to today in UTC). */
  asOf: isoDate.optional(),
  /** Cents per mile, as on the Schedule C page. */
  mileageRate: z.number().min(0).max(500).optional(),
  filing: z.enum(FILINGS).default("single"),
  /** Dollars. */
  wages: dollarsIn.min(0).default(0),
  otherIncome: dollarsIn.default(0),
  withholding: dollarsIn.min(0).default(0),
  priorYearTax: dollarsIn.min(0).nullable().optional(),
  priorAgiOver150k: z.boolean().default(false),
  /** Last year's AGI, dollars (Form 1040 line 11); when given it decides the 110% rule, not the checkbox. */
  priorYearAgi: dollarsIn.nullable().optional(),
  /** Qualified business loss carried in (Form 8995 line 3), dollars; null or left out = from the books. */
  qbiLossCarryforward: dollarsIn.min(0).nullable().optional(),
  /** Self-employed health insurance premiums (Schedule 1 line 17), dollars. */
  seHealthInsurance: dollarsIn.min(0).default(0),
  /** The seller's own SEP, SIMPLE or solo 401(k) contributions (Schedule 1 line 16), dollars. */
  seRetirement: dollarsIn.min(0).default(0),
  /** Dollars paid toward each of the four dates. */
  paid: z.array(dollarsIn.min(0)).max(4).default([]),
});

routes.post("/estimated-tax", validate("json", etBody), async (c) => {
  const q = c.req.valid("json");
  const asOf = q.asOf ?? new Date().toISOString().slice(0, 10);
  const cents = (d: number) => Math.round(d * 100);
  const [books, carry] = await Promise.all([
    profitToDateByPeriod(c.var.ctx, c.var.tenant.orgId, q.year, asOf, q.mileageRate ?? null),
    qbiCarryIn(c.var.ctx, c.var.tenant.orgId, q.year, q.qbiLossCarryforward ?? null, saved(c)),
  ]);
  const est = estimate({
    year: q.year,
    asOf,
    filing: q.filing,
    wages: cents(q.wages),
    otherIncome: cents(q.otherIncome),
    withholding: cents(q.withholding),
    priorYearTax: q.priorYearTax == null ? null : cents(q.priorYearTax),
    priorAgiOver150k: q.priorAgiOver150k,
    priorYearAgi: q.priorYearAgi == null ? null : cents(q.priorYearAgi),
    paid: q.paid.map(cents),
    profitToDate: books.profitToDate,
    homeOffice: books.homeOffice != null,
    qbiLossCarryforward: carry.cents,
    seHealthInsurance: cents(q.seHealthInsurance),
    seRetirement: cents(q.seRetirement),
  });
  return c.json({
    ...est,
    rows: est.rows.map((r, i) => ({ ...r, homeOfficeToDate: books.homeOfficeToDate[i] ?? null })),
    homeOffice: books.homeOffice,
    qbiLossCarryIn: carry,
    warnings: [...est.warnings, ...carry.warnings, ...books.warnings],
  });
});

// The seller's figures for the estimated-tax page, saved per tax year so every device shows the same
// ones. Owner and admins only: wages, withholding and last year's tax are the taxpayer's own, not the
// shop's books, so an editor or viewer keeps using the page with figures that stay in their browser.
// The calculation above still takes its figures in the POST body; this only stores them.
const estimateSettingsBody = z.object({
  filing: z.enum(FILINGS),
  wages: dollarsIn.min(0),
  otherIncome: dollarsIn,
  withholding: dollarsIn.min(0),
  priorYearTax: dollarsIn.min(0).nullable(),
  priorAgiOver150k: z.boolean(),
  priorYearAgi: dollarsIn.nullable().default(null),
  mileageRate: z.number().min(0).max(500).nullable(),
  qbiLossCarryforward: dollarsIn.min(0).nullable().default(null),
  seHealthInsurance: dollarsIn.min(0).default(0),
  seRetirement: dollarsIn.min(0).default(0),
  paid: z.tuple([dollarsIn.min(0), dollarsIn.min(0), dollarsIn.min(0), dollarsIn.min(0)]),
});

routes.get(
  "/estimated-tax/settings/:year",
  requireRole("admin"),
  validate("param", yearParam),
  async (c) => {
    const { year } = c.req.valid("param");
    return c.json({
      year,
      settings: await getEstimateSettings(c.var.ctx, c.var.tenant.orgId, year),
    });
  },
);

routes.put(
  "/estimated-tax/settings/:year",
  requireRole("admin"),
  validate("param", yearParam),
  validate("json", estimateSettingsBody),
  async (c) => {
    const { year } = c.req.valid("param");
    await putEstimateSettings(c.var.ctx, c.var.tenant.orgId, year, c.req.valid("json"));
    return c.json({
      year,
      settings: await getEstimateSettings(c.var.ctx, c.var.tenant.orgId, year),
    });
  },
);

routes.delete(
  "/estimated-tax/settings/:year",
  requireRole("admin"),
  validate("param", yearParam),
  async (c) => {
    const { year } = c.req.valid("param");
    if (!(await deleteEstimateSettings(c.var.ctx, c.var.tenant.orgId, year))) {
      throw notFound("Estimated-tax figures");
    }
    return c.json({ ok: true });
  },
);

// The California 540-ES figures on the same page (services/books/ca-estimate-settings.ts), saved per tax
// year for the same owner and admins: last year's California tax and state withholding are the taxpayer's
// own. The calendar feed reads them to list the 540-ES dates with their amounts.
const caEstimateSettingsBody = z.object({
  resident: z.boolean(),
  caAgi: dollarsIn.nullable(),
  itemized: dollarsIn.min(0).nullable(),
  dependents: z.number().int().min(0).max(20),
  extraPersonal: z.number().int().min(0).max(4),
  priorYearTax: dollarsIn.min(0).nullable(),
  priorYearAgi: dollarsIn.nullable(),
  withholding: dollarsIn.min(0),
  paid: z.tuple([dollarsIn.min(0), dollarsIn.min(0), dollarsIn.min(0), dollarsIn.min(0)]),
});

routes.get(
  "/estimated-tax/california/:year",
  requireRole("admin"),
  validate("param", yearParam),
  async (c) => {
    const { year } = c.req.valid("param");
    return c.json({
      year,
      settings: await getCaEstimateSettings(c.var.ctx, c.var.tenant.orgId, year),
    });
  },
);

routes.put(
  "/estimated-tax/california/:year",
  requireRole("admin"),
  validate("param", yearParam),
  validate("json", caEstimateSettingsBody),
  async (c) => {
    const { year } = c.req.valid("param");
    await putCaEstimateSettings(c.var.ctx, c.var.tenant.orgId, year, c.req.valid("json"));
    return c.json({
      year,
      settings: await getCaEstimateSettings(c.var.ctx, c.var.tenant.orgId, year),
    });
  },
);

routes.delete(
  "/estimated-tax/california/:year",
  requireRole("admin"),
  validate("param", yearParam),
  async (c) => {
    const { year } = c.req.valid("param");
    if (!(await deleteCaEstimateSettings(c.var.ctx, c.var.tenant.orgId, year))) {
      throw notFound("California estimated-tax figures");
    }
    return c.json({ ok: true });
  },
);

// The one mileage rate saved with a year's estimated-tax figures, alone, for every member. The Schedule C page
// fills its rate box from it, and an earlier year's Form 8829 carryover into a later year is priced at it
// (services/books/service.ts, `priorForm8829Carryover`), whose note already names it on every member's
// worksheet. So an editor or viewer sees line 9 at the same rate; the rest of the saved figures (wages,
// withholding, last year's tax) stay owner and admin only, above.
routes.get("/mileage-rate/:year", validate("param", yearParam), async (c) => {
  const { year } = c.req.valid("param");
  const s = await getEstimateSettings(c.var.ctx, c.var.tenant.orgId, year);
  return c.json({ year, mileageRate: s?.mileageRate ?? null });
});

// The 1040-ES reminder email for the signed-in member (services/books/estimate-reminders.ts): on or off,
// the next due date and the day its reminder goes out. Owner and admins only, like the saved figures the
// amount in it comes from.
routes.get("/estimated-tax/reminder", requireRole("admin"), async (c) => {
  const t = c.var.tenant;
  return c.json(await getReminderSetting(c.var.ctx, t.orgId, t.userId));
});

routes.put(
  "/estimated-tax/reminder",
  requireRole("admin"),
  validate("json", z.object({ enabled: z.boolean() })),
  async (c) => {
    const t = c.var.tenant;
    const { enabled } = c.req.valid("json");
    return c.json(await setReminder(c.var.ctx, t.orgId, t.userId, enabled));
  },
);

// The same dates and amounts as a link a calendar app subscribes to (services/books/estimate-calendar.ts):
// one per owner or admin, made, reset and turned off by that member; the link is shown only once.
routes.get("/estimated-tax/calendar-feed", requireRole("admin"), async (c) => {
  const t = c.var.tenant;
  return c.json(await calendarFeedStatus(c.var.ctx, t.orgId, t.userId));
});

routes.post("/estimated-tax/calendar-feed", requireRole("admin"), async (c) => {
  const t = c.var.tenant;
  return c.json(await resetCalendarFeed(c.var.ctx, t.orgId, t.userId), 201);
});

routes.delete("/estimated-tax/calendar-feed", requireRole("admin"), async (c) => {
  const t = c.var.tenant;
  return c.json(await deleteCalendarFeed(c.var.ctx, t.orgId, t.userId));
});

// A platform's Form 1099-K against the books. The form's figures come in the POST body and nothing is
// stored, as with the estimated-tax calculation above.
const formDollars = z.number().finite().min(0).max(1e9);
const recBody = z.object({
  year: z.number().int().min(2000).max(2100),
  platform: z.enum(PLATFORMS),
  /** Dollars, box 1a. */
  box1a: formDollars,
  /** Dollars, boxes 5a-5l; null for a blank box. */
  months: z.array(formDollars.nullable()).length(12).nullable().optional(),
  box3: z.number().int().min(0).max(1e8).nullable().optional(),
});

routes.post("/1099k-reconcile", validate("json", recBody), async (c) => {
  const q = c.req.valid("json");
  const cents = (d: number) => Math.round(d * 100);
  const pnl = await pnlReport(c.var.ctx, c.var.tenant.orgId, `${q.year}-01-01`, `${q.year}-12-31`);
  return c.json(
    reconcile1099k({
      year: q.year,
      platform: q.platform,
      box1aCents: cents(q.box1a),
      monthsCents: q.months?.map((m) => (m == null ? null : cents(m))) ?? null,
      box3Transactions: q.box3 ?? null,
      books: pnl.cells.filter((cell) => cell.platform === q.platform),
    }),
  );
});

// The deposits on a bank statement checked against the payouts the books expect per platform and month
// (shared/reconcile-payouts.ts). The statement comes in the POST body and nothing is stored.
const payoutBody = z.object({
  csv: z.string().min(1).max(MAX_IMPORT_BYTES),
  chargesAre: z.enum(["positive", "negative"]).optional(),
  exclude: z.array(z.number().int().min(1)).max(2000).optional(),
});

routes.post("/payout-reconcile", validate("json", payoutBody), async (c) => {
  const q = c.req.valid("json");
  let parsed: ReturnType<typeof parseStatement>;
  try {
    parsed = parseStatement(q.csv, { chargesAre: q.chargesAre });
  } catch (e) {
    if (e instanceof ImportFormatError) throw badRequest(e.message, e.details);
    throw e;
  }
  if (!parsed.period) throw badRequest("No row of this statement has a readable date.");
  const { from, to } = parsed.period;
  const pnl = await pnlReport(
    c.var.ctx,
    c.var.tenant.orgId,
    `${from.slice(0, 7)}-01`,
    `${to.slice(0, 7)}-31`,
  );
  return c.json({
    ...reconcilePayouts({
      from,
      to,
      deposits: parsed.moneyIn,
      books: pnl.cells,
      exclude: q.exclude,
      platforms: PLATFORMS,
      labels: PLATFORM_LABELS,
    }),
    signRule: parsed.signRule,
    chargesAre: parsed.chargesAre,
    warnings: parsed.warnings.filter((w) => !w.includes("money in and were left out")),
  });
});

const dollars = (cents: number | null) => (cents == null ? "" : (cents / 100).toFixed(2));

function scheduleCCsvRows(
  ws: ScWorksheet & {
    businessMiles: number;
    partIV?: PartIV;
    partIVStatement?: VehiclePartIV[];
    form8995?: Form8995Figures;
  },
  mileageRate: number | null,
): CsvRow[] {
  const partIVRows: CsvRow[] = ws.partIV
    ? ws.partIV.lines.map((l) => [
        "IV",
        l.line,
        l.label,
        l.value ?? "",
        l.line === "44a"
          ? [l.note, mileageNote(mileageRate)].filter(Boolean).join(" ")
          : (l.note ?? ""),
      ])
    : [["IV", "44a", "Business miles", ws.businessMiles.toFixed(1), mileageNote(mileageRate)]];
  // The second and later vehicles: the same lines, for a statement attached to the return.
  const statementRows: CsvRow[] = (ws.partIVStatement ?? []).flatMap((p) =>
    p.lines.map((l) => [
      "IV statement",
      l.line,
      `${vehicleLabel(p.vehicle, p.name)}: ${l.label}`,
      l.value ?? "",
      l.note ?? "",
    ]),
  );
  // Where the statement goes, quoted from the Schedule C instructions, above its rows.
  if (statementRows.length > 0) {
    statementRows.unshift(["IV statement", "", "Where it goes", "", PART_IV_STATEMENT_RULE]);
  }
  return [
    [`Schedule C worksheet ${ws.year}`],
    [ws.disclaimer],
    [],
    ["Part", "Line", "Description", "Amount (USD)", "Note"],
    ...ws.lines.map((l) => ["I/II", l.line, l.label, dollars(l.amountCents), l.note ?? ""]),
    ...ws.partIII.map((l) => ["III", l.line, l.label, dollars(l.amountCents), l.note ?? ""]),
    ...ws.otherExpenses.map((l) => ["V", l.line, l.label, dollars(l.amountCents), ""]),
    ...partIVRows,
    ...statementRows,
    ...(ws.form8829
      ? [
          [],
          [`Form 8829 ${ws.year} (regular method; line 36 is line 30 above)`],
          ...ws.form8829.lines.map((l) => ["8829", l.line, l.label, f8829Text(l), l.note ?? ""]),
          [
            "8829",
            "",
            "Simplified method for the same space, for comparison",
            dollars(ws.form8829.simplifiedCents),
            "",
          ],
        ]
      : []),
    ...donationCsvRows(ws.donations),
    ...(ws.form8995
      ? [
          [],
          [`Form 8995 ${ws.year}, this business (lines 5 to 15 need the whole return)`],
          ...ws.form8995.lines.map((l) => [
            "8995",
            l.line,
            l.label,
            dollars(l.amountCents),
            l.note ?? "",
          ]),
        ]
      : []),
    ...ws.warnings.map((w) => ["", "", "Warning", "", w]),
  ];
}

/** The donations list (Publication 526) under the worksheet: one row per item, with its ceiling. */
function donationCsvRows(d: ScWorksheet["donations"]): CsvRow[] {
  if (!d) return [];
  return [
    [],
    [
      "Donations",
      "Donated",
      "Item",
      "Cost (USD)",
      "Value (USD)",
      "From opening inventory",
      "Most a charitable deduction can be (USD)",
    ],
    ...d.items.map((i) => [
      "",
      i.donatedDate,
      i.sku ? `${i.title} (${i.sku})` : i.title,
      dollars(i.costCents),
      dollars(i.valueCents),
      i.fromOpening ? "yes" : "no",
      dollars(i.deductibleCents),
    ]),
    ["", "", "Total", dollars(d.costCents), "", "", dollars(d.deductibleCents)],
    [],
  ];
}

routes.get("/schedule-c.csv", validate("query", scQuery), async (c) => {
  const q = c.req.valid("query");
  const ws = await scheduleCWorksheet(
    c.var.ctx,
    c.var.tenant.orgId,
    q.year,
    q.mileageRate ?? null,
    saved(c),
  );
  return new Response(toCsv(scheduleCCsvRows(ws, q.mileageRate ?? null)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename=${csvCell(`schedule-c-worksheet-${ws.year}.csv`)}`,
    },
  });
});

// The same worksheet as a PDF (services/books/worksheet-pdf.ts), with the shop's name on it.
async function shopName(c: { var: AppEnv["Variables"] }): Promise<string> {
  const org = await c.var.ctx.db
    .select({ name: organization.name })
    .from(organization)
    .where(eq(organization.id, c.var.tenant.orgId))
    .get();
  return org?.name ?? "";
}

routes.get("/schedule-c.pdf", validate("query", scQuery), async (c) => {
  const q = c.req.valid("query");
  const rate = q.mileageRate ?? null;
  const [ws, name] = await Promise.all([
    scheduleCWorksheet(c.var.ctx, c.var.tenant.orgId, q.year, rate, saved(c)),
    shopName(c),
  ]);
  return new Response(scheduleCPdf({ worksheet: ws, shopName: name, mileageRate: rate }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename=${csvCell(`schedule-c-worksheet-${ws.year}.pdf`)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
});

// Year-end records: the lists behind worksheet line 41, the business miles and the typed-in expenses.
const csvDownload = (rows: CsvRow[], filename: string) =>
  new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename=${csvCell(filename)}`,
    },
  });

const categoryLabel = (c: ExpenseCategory) => {
  const s = c.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

routes.get("/closing-inventory.csv", validate("query", yearParam), async (c) => {
  const { year } = c.req.valid("query");
  const items = await yearEndInventory(c.var.ctx, c.var.tenant.orgId, year);
  return csvDownload(closingInventoryList(year, items).rows, `closing-inventory-${year}.csv`);
});

routes.get("/mileage-log.csv", validate("query", scQuery), async (c) => {
  const q = c.req.valid("query");
  const trips = await yearEndTrips(c.var.ctx, c.var.tenant.orgId, q.year);
  return csvDownload(
    mileageLog(q.year, trips, q.mileageRate ?? null).rows,
    `mileage-log-${q.year}.csv`,
  );
});

routes.get("/expenses.csv", validate("query", yearParam), async (c) => {
  const { year } = c.req.valid("query");
  const rows = await yearEndExpenses(c.var.ctx, c.var.tenant.orgId, year);
  const list = expenseList(year, rows, {
    category: categoryLabel,
    platform: (p) => PLATFORM_LABELS[p as Platform] ?? p,
  });
  return csvDownload(list.rows, `expenses-${year}.csv`);
});

// The year-end package: every file above for one tax year in one ZIP, for the seller's records or their
// preparer, with a README that names each file and the figure it totals to. Built from the same functions
// as the single downloads, so each file in the ZIP is byte for byte the one its own link gives.
routes.get("/year-end.zip", validate("query", scQuery), async (c) => {
  const q = c.req.valid("query");
  const { ctx } = c.var;
  const { orgId } = c.var.tenant;
  const rate = q.mileageRate ?? null;
  const from = `${q.year}-01-01`;
  const to = `${q.year}-12-31`;
  const platformLabel = (p: string) => PLATFORM_LABELS[p as Platform] ?? p;
  const [ws, items, trips, expenseRows, ledger, name, receiptRows, purchaseRows, pnl] =
    await Promise.all([
      scheduleCWorksheet(ctx, orgId, q.year, rate, saved(c)),
      yearEndInventory(ctx, orgId, q.year),
      yearEndTrips(ctx, orgId, q.year),
      yearEndExpenses(ctx, orgId, q.year),
      salesLedger(ctx, orgId, from, to),
      shopName(c),
      yearReceipts(ctx, orgId, q.year),
      yearPurchaseReceipts(ctx, orgId, q.year),
      pnlReport(ctx, orgId, from, to),
    ]);
  const statement = buildPnlStatement(pnl);
  // Read one at a time: a shop's receipts are capped (SHOP_RECEIPT_LIMIT_BYTES), so they fit in memory.
  const receiptFiles: { name: string; data: Uint8Array }[] = [];
  for (const r of receiptRows) {
    receiptFiles.push({ name: receiptZipName(r), data: await receiptBytes(ctx, r.id, r.size) });
  }
  for (const r of purchaseRows) {
    receiptFiles.push({
      name: purchaseReceiptZipName(r),
      data: await receiptBytes(ctx, r.id, r.size, "purchase_receipt_chunk"),
    });
  }
  const inventory = closingInventoryList(q.year, items);
  const log = mileageLog(q.year, trips, rate);
  const expenses = expenseList(q.year, expenseRows, {
    category: categoryLabel,
    platform: platformLabel,
  });
  const ledgerRows = ledgerCsvRows(ledger, platformLabel);
  const journal = buildJournal(ledger, {
    accounts: { ...DEFAULT_JOURNAL_ACCOUNTS },
    includeCogs: false,
    platformLabel,
  });
  const files = yearEndPackageFiles(q.year);
  const csv = {
    worksheet: toCsv(scheduleCCsvRows(ws, rate)),
    ledger: toCsv(ledgerRows),
    inventory: toCsv(inventory.rows),
    mileage: toCsv(log.rows),
    expenses: toCsv(expenses.rows),
    journal: toCsv(journalCsvRows(journal)),
  };
  const readme = yearEndReadme({
    year: q.year,
    generatedAt: new Date().toISOString(),
    worksheet: ws,
    mileageRate: rate,
    counts: {
      ledgerRows: ledger.rows.length,
      revenueCents: ledger.totals.revenueCents,
      inventoryItems: inventory.count,
      inventoryCents: inventory.totalCents,
      trips: log.count,
      miles: log.miles,
      line9Cents: log.line9Cents,
      expenses: expenses.count,
      expensesCents: expenses.totalCents,
      pnlNetProfitCents: pnl.total.netProfitCents,
    },
    receipts: {
      files: receiptRows.length,
      expenses: new Set(receiptRows.map((r) => r.expenseId)).size,
      rebuilt: receiptRows.filter((r) => r.rebuilt).map(receiptZipName),
    },
    purchaseReceipts: {
      files: purchaseRows.length,
      lots: new Set(purchaseRows.flatMap((r) => (r.lotId ? [r.lotId] : []))).size,
      items: new Set(purchaseRows.flatMap((r) => (r.itemId ? [r.itemId] : []))).size,
      rebuilt: purchaseRows.filter((r) => r.rebuilt).map(purchaseReceiptZipName),
    },
  });
  const body = zip([
    { name: files.readme, data: readme },
    { name: files.worksheet, data: csv.worksheet },
    {
      name: files.worksheetPdf,
      data: scheduleCPdf({ worksheet: ws, shopName: name, mileageRate: rate }),
    },
    { name: files.ledger, data: csv.ledger },
    { name: files.pnl, data: pnlStatementCsv(statement, name) },
    { name: files.pnlPdf, data: pnlStatementPdf(statement, name) },
    { name: files.inventory, data: csv.inventory },
    { name: files.mileage, data: csv.mileage },
    { name: files.expenses, data: csv.expenses },
    { name: files.journal, data: csv.journal },
    ...receiptFiles,
  ]);
  return new Response(body, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename=${csvCell(`seller-books-year-end-${q.year}.zip`)}`,
      "Cache-Control": "no-store",
    },
  });
});

export default routes;
