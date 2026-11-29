// The sample shop: a made-up month-by-month year of reselling for a new seller to try the books on
// before they have their own reports to hand (POST /api/orgs/sample, services/books/sample-shop.ts).
// Everything here is invented: the items, prices, fees, buyers, places and trips. The files are written
// in the same layouts the real importers read (an eBay Transaction report, a sourcing sheet), so the
// sample goes through the same code as a seller's own files and shows what that code really does.
//
// The dates are spread over the current calendar year up to yesterday, so the Profit & loss page (which
// opens on this year) shows them. In the first weeks of January there is too little of the year, so
// the sample is dated last year instead and says so.

export const SAMPLE_SHOP_NAME = "Sample shop (made-up data)";

/** Stored in organization.metadata; only the server sets it (POST /api/orgs/sample). */
export const SAMPLE_METADATA = JSON.stringify({ sample: true });

export function isSampleMetadata(metadata: string | null | undefined): boolean {
  if (!metadata) return false;
  try {
    const v = JSON.parse(metadata) as unknown;
    return typeof v === "object" && v !== null && (v as { sample?: unknown }).sample === true;
  } catch {
    return false;
  }
}

interface SampleItem {
  title: string;
  sku: string | null;
  costCents: number;
  /** Where in the window it was bought, 0 = first day, 1 = last. */
  bought: number;
  /** Where in the window it sold on eBay, or null for still in stock. */
  sold: number | null;
  priceCents: number;
  shippingCents: number;
  labelCents: number;
}

// Made-up stock. One sale has no SKU, so the "Link sales to the items they sold" step has something to
// show; two items are still in stock at the end, so the stock report and line 41 have something to count.
const ITEMS: readonly SampleItem[] = [
  {
    title: "Levi's 501 jeans 32x30",
    sku: "SB-JEANS-1",
    costCents: 600,
    bought: 0,
    sold: 0.12,
    priceCents: 4200,
    shippingCents: 650,
    labelCents: 575,
  },
  {
    title: "Pyrex mixing bowl set",
    sku: "SB-PYREX-1",
    costCents: 800,
    bought: 0.02,
    sold: 0.24,
    priceCents: 5500,
    shippingCents: 1200,
    labelCents: 1135,
  },
  {
    title: "35mm film camera, untested",
    sku: "SB-CAM-1",
    costCents: 1500,
    bought: 0.1,
    sold: 0.38,
    priceCents: 12000,
    shippingCents: 900,
    labelCents: 840,
  },
  {
    title: "Wool crew sweater, size M",
    sku: "SB-SWTR-1",
    costCents: 400,
    bought: 0.2,
    sold: 0.5,
    priceCents: 2800,
    shippingCents: 550,
    labelCents: 510,
  },
  {
    title: "Cast iron skillet, 10 inch",
    sku: "SB-SKIL-1",
    costCents: 1000,
    bought: 0.3,
    sold: 0.66,
    priceCents: 4500,
    shippingCents: 1400,
    labelCents: 1325,
  },
  {
    title: "Denim trucker jacket",
    sku: "SB-JKT-1",
    costCents: 900,
    bought: 0.45,
    sold: 0.82,
    priceCents: 6000,
    shippingCents: 800,
    labelCents: 745,
  },
  {
    title: "Hardcover cookbook",
    sku: null,
    costCents: 200,
    bought: 0.5,
    sold: 0.9,
    priceCents: 1800,
    shippingCents: 450,
    labelCents: 425,
  },
  {
    title: "Blue glass vase",
    sku: "SB-VASE-1",
    costCents: 300,
    bought: 0.6,
    sold: null,
    priceCents: 0,
    shippingCents: 0,
    labelCents: 0,
  },
  {
    title: "Board game, complete",
    sku: "SB-GAME-1",
    costCents: 500,
    bought: 0.7,
    sold: null,
    priceCents: 0,
    shippingCents: 0,
    labelCents: 0,
  },
];

export interface SampleExpense {
  date: string;
  category: "supplies" | "office" | "software_subscriptions";
  amountCents: number;
  vendor: string;
  memo: string;
}

export interface SampleTrip {
  date: string;
  purpose: string;
  startPlace: string;
  endPlace: string;
  milesTenths: number;
  roundTrip: boolean;
}

export interface SampleShop {
  /** The tax year the sample is dated in. */
  year: number;
  /** True when it is dated last year (the first weeks of January). */
  lastYear: boolean;
  /** A sourcing sheet in the layout the inventory import reads (services/importers/inventory-sheet.ts). */
  sourcingSheet: string;
  /** An eBay Transaction report in the layout its importer reads (services/importers/ebay.ts). */
  ebayReport: string;
  expenses: SampleExpense[];
  trips: SampleTrip[];
}

const DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
/** eBay's own date style, "Jan 5, 2026". */
const ebayDate = (t: number) => {
  const d = new Date(t);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
};
const money = (cents: number) => (cents / 100).toFixed(2);
const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const csvRow = (cells: string[]) => cells.map(csvCell).join(",");

/** The window the sample's dates fall in: 2 January to yesterday, or all of last year in early January. */
export function sampleWindow(now: Date): {
  year: number;
  lastYear: boolean;
  start: number;
  end: number;
} {
  const y = now.getUTCFullYear();
  const yesterday = Date.UTC(y, now.getUTCMonth(), now.getUTCDate()) - DAY;
  const start = Date.UTC(y, 0, 2);
  // Under four weeks of the year is too short to spread a year's sample over.
  if (yesterday - start < 28 * DAY) {
    return {
      year: y - 1,
      lastYear: true,
      start: Date.UTC(y - 1, 0, 2),
      end: Date.UTC(y - 1, 11, 30),
    };
  }
  return { year: y, lastYear: false, start, end: yesterday };
}

/** Final value fee for the sample: an invented flat 13% of the item and shipping, plus 40 cents. */
const sampleFeeCents = (i: SampleItem) => Math.round((i.priceCents + i.shippingCents) * 0.13);

export function sampleShop(now: Date): SampleShop {
  const w = sampleWindow(now);
  const at = (f: number) => {
    const t = w.start + Math.round((f * (w.end - w.start)) / DAY) * DAY;
    return Math.min(Math.max(t, w.start), w.end);
  };

  const sheet = [csvRow(["Item", "SKU", "Qty", "Unit Cost", "Date Bought"])];
  for (const i of ITEMS)
    sheet.push(csvRow([i.title, i.sku ?? "", "1", money(i.costCents), iso(at(i.bought))]));

  const header = [
    "Transaction creation date",
    "Type",
    "Order number",
    "Item ID",
    "Transaction ID",
    "Item title",
    "Custom label",
    "Quantity",
    "Item subtotal",
    "Shipping and handling",
    "Final Value Fee - fixed",
    "Final Value Fee - variable",
    "Gross transaction amount",
    "Net amount",
    "Transaction currency",
    "Description",
  ];
  const rows: string[] = [];
  let n = 0;
  for (const i of ITEMS) {
    if (i.sold === null) continue;
    n++;
    // A sale is never dated before the item was bought, whatever the window's rounding does.
    const t = Math.max(at(i.sold), at(i.bought));
    const order = `00-${String(10000 + n)}-${String(20000 + n)}`;
    const fee = sampleFeeCents(i);
    const net = i.priceCents + i.shippingCents - 40 - fee;
    rows.push(
      csvRow([
        ebayDate(t),
        "Order",
        order,
        `9000000000${n}`,
        `S-${1000 + n}`,
        i.title,
        i.sku ?? "--",
        "1",
        money(i.priceCents),
        money(i.shippingCents),
        "-0.40",
        `-${money(fee)}`,
        money(i.priceCents + i.shippingCents),
        money(net),
        "USD",
        "--",
      ]),
    );
    rows.push(
      csvRow([
        ebayDate(t + DAY <= w.end ? t + DAY : t),
        "Shipping label",
        order,
        "--",
        `S-${1500 + n}`,
        "--",
        "--",
        "--",
        "--",
        "--",
        "--",
        "--",
        `-${money(i.labelCents)}`,
        `-${money(i.labelCents)}`,
        "USD",
        "USPS Ground Advantage",
      ]),
    );
  }
  rows.push(
    csvRow([
      ebayDate(at(0.55)),
      "Other fee",
      "--",
      "--",
      "S-1900",
      "--",
      "--",
      "--",
      "--",
      "--",
      "--",
      "--",
      "-6.80",
      "-6.80",
      "USD",
      "Promoted Listings - General fee",
    ]),
  );
  const ebayReport = [
    csvRow(["Transaction report"]),
    csvRow([`Start date: ${ebayDate(w.start)}`, `End date: ${ebayDate(w.end)}`]),
    csvRow(["Seller: sample_shop"]),
    "",
    csvRow(header),
    ...rows,
    "",
    csvRow([`Sample data made up by Seller Books, not a real eBay report`]),
  ].join("\n");

  const expenses: SampleExpense[] = [
    {
      date: iso(at(0.05)),
      category: "supplies",
      amountCents: 2499,
      vendor: "Packing supply store",
      memo: "Poly mailers, 100 (sample)",
    },
    {
      date: iso(at(0.4)),
      category: "supplies",
      amountCents: 1850,
      vendor: "Packing supply store",
      memo: "Bubble wrap and tape (sample)",
    },
    {
      date: iso(at(0.6)),
      category: "office",
      amountCents: 1299,
      vendor: "Office supply store",
      memo: "Thermal shipping labels (sample)",
    },
  ];
  const trips: SampleTrip[] = [
    {
      date: iso(at(0)),
      purpose: "Thrift store sourcing run (sample)",
      startPlace: "Home",
      endPlace: "Thrift stores on Main St",
      milesTenths: 124,
      roundTrip: true,
    },
    {
      date: iso(at(0.3)),
      purpose: "Estate sale pickup (sample)",
      startPlace: "Home",
      endPlace: "Estate sale",
      milesTenths: 87,
      roundTrip: true,
    },
    {
      date: iso(at(0.6)),
      purpose: "Flea market sourcing (sample)",
      startPlace: "Home",
      endPlace: "County flea market",
      milesTenths: 215,
      roundTrip: true,
    },
  ];

  return {
    year: w.year,
    lastYear: w.lastYear,
    sourcingSheet: sheet.join("\n"),
    ebayReport,
    expenses,
    trips,
  };
}
