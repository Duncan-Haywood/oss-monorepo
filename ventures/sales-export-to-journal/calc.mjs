// Sales export -> journal, any platform. Drop the CSV you have; this works out which of seventeen
// platforms wrote it (AdSense, Airbnb, Amazon, eBay, Etsy, Fiverr, Gumroad, KDP, Ko-fi/Buy Me a Coffee/Teachable, Paddle, Patreon/Lemon Squeezy, PayPal, Shopify, Square, Stripe, Upwork) by running each
// platform's own reader over it and keeping the one that understands the most rows, then hands back
// that engine's journals. The readers are unmodified copies of the per-platform tools in this
// portfolio, kept byte-identical by copy-engines.mjs (engines.test.mjs fails on drift); detect.test.mjs feeds every engine's own
// sample report to the hub and fails if the wrong platform wins.
import * as adsense from "./engines/adsense.mjs";
import * as airbnb from "./engines/airbnb.mjs";
import * as amazon from "./engines/amazon.mjs";
import * as distrokid from "./engines/distrokid.mjs";
import * as ebay from "./engines/ebay.mjs";
import * as etsy from "./engines/etsy.mjs";
import * as fiverr from "./engines/fiverr.mjs";
import * as gumroad from "./engines/gumroad.mjs";
import * as kdp from "./engines/kdp.mjs";
import * as kofi from "./engines/kofi.mjs";
import * as paddle from "./engines/paddle.mjs";
import * as patreon from "./engines/patreon.mjs";
import * as paypal from "./engines/paypal.mjs";
import * as shopify from "./engines/shopify.mjs";
import * as square from "./engines/square.mjs";
import * as stripe from "./engines/stripe.mjs";
import * as upwork from "./engines/upwork.mjs";

export const PLATFORMS = [
  { id: "adsense", label: "YouTube / Google AdSense payments", engine: adsense },
  { id: "airbnb", label: "Airbnb host transaction history", engine: airbnb },
  { id: "amazon", label: "Amazon settlement report", engine: amazon },
  { id: "distrokid", label: "DistroKid bank details / earnings report", engine: distrokid },
  { id: "ebay", label: "eBay Transaction report", engine: ebay },
  { id: "etsy", label: "Etsy payment account statement", engine: etsy },
  { id: "fiverr", label: "Fiverr earnings history", engine: fiverr },
  { id: "gumroad", label: "Gumroad sales export", engine: gumroad },
  { id: "kdp", label: "Amazon KDP royalty report", engine: kdp },
  { id: "kofi", label: "Ko-fi, Buy Me a Coffee or Teachable transactions export", engine: kofi },
  { id: "paddle", label: "Paddle transactions export", engine: paddle },
  { id: "patreon", label: "Patreon or Lemon Squeezy earnings export", engine: patreon },
  { id: "paypal", label: "PayPal Activity report", engine: paypal },
  { id: "shopify", label: "Shopify Payments payout transactions", engine: shopify },
  { id: "square", label: "Square Transactions export", engine: square },
  { id: "stripe", label: "Stripe payout reconciliation report", engine: stripe },
  { id: "upwork", label: "Upwork transaction history", engine: upwork },
];
// Header words only that platform's export carries. A boost, not a requirement: real exports drift,
// and the generic readers (Gumroad, Shopify) will happily parse a Stripe file as a worse fit, so the
// signature is what breaks that tie while a drifted header still falls back to row counts.
const SIGNATURES = {
  adsense: ["us tax withholding", "adsense"],
  airbnb: ["confirmation code", "arriving by date"],
  amazon: ["settlement-id", "amount-description"],
  distrokid: ["isrc", "songwriter royalties withheld"],
  ebay: ["transaction creation date", "payout currency"],
  etsy: ["fees & taxes", "fees-&-taxes"],
  fiverr: ["date,order id,type", "order id,type,description"],
  gumroad: ["sale id", "purchase id"],
  kdp: ["asin/isbn", "printing cost", "kenp"],
  kofi: ["transactiontype", "datetime (utc)"],
  paddle: ["paddle fee", "billed at"],
  patreon: ["pledge amount", "platform fee"],
  paypal: ["balance impact", "transaction id,item title"],
  shopify: ["payout status", "automatic payout"],
  square: ["total collected", "gross sales"],
  stripe: ["automatic_payout_id", "reporting_category", "balance_transaction_id", "transfer date (utc)", "available on (utc)"],
  upwork: ["ref id", "amount in local currency"],
};
// The boost scales with the file. Scores grow ten points a row, and a reader that half-understands
// a foreign file (rows it "kept" with a warning, not an error) ties the right reader row for row, so a
// flat 400 decided small files and lost on large ones: a 462-row Shopify payout read as AdSense, a
// 270-row Fiverr history as AdSense, a 301-row Gumroad export as KDP. At least 400 keeps every small
// file's ranking as it was; the base score itself doubles a matching reader on a large file.
const headOf = (text) => String(text).split(/\r?\n/, 40).join("\n").toLowerCase();
const signatureBoost = (id, head, base) => (SIGNATURES[id].some((t) => head.includes(t)) ? Math.max(400, base) : 0);
export const platform = (id) => PLATFORMS.find((p) => p.id === id);

const REJECTED = /does not look like|file is empty|no header/i;

// How well did this platform's reader understand the file? A reader that refuses the header scores
// nothing; otherwise rows it kept and journals it could build count for, unexplained errors against.
export function score(r) {
  if (r.findings.some((f) => f.severity === "error" && REJECTED.test(f.title))) return 0;
  const rows = r.summary.rows || 0;
  if (!rows) return 0;
  const errors = r.findings.filter((f) => f.severity === "error").length;
  const agreed = (Array.isArray(r.reconciliation) ? r.reconciliation : []).filter((x) => x.agrees === true || x.agree === true).length;
  return Math.max(1, rows * 10 + r.journals.length * 5 + agreed * 20 - errors * 15);
}

export function detect(text, opts = {}) {
  const head = headOf(text); // once, not once per platform: the split was a tenth of a large file's read
  const ranked = PLATFORMS.map((p) => {
    const result = p.engine.validate(text, { ...opts, mapping: undefined, orders: undefined }); // the second file never sways detection
    const base = score(result);
    return { id: p.id, label: p.label, score: base ? base + signatureBoost(p.id, head, base) : 0 };
  }).sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best || best.score <= 0) return { id: null, ranked, confident: false };
  return { id: best.id, ranked, confident: confidentLead(ranked) };
}

// Confident when the runner-up scores under 60% of the winner; closer than that, the page says
// "close" and asks the user to confirm the platform.
export const confidentLead = (ranked) => !ranked[1] || ranked[1].score < ranked[0].score * 0.6;

// Run the reader for `id`, or the detected one. `mapping` is parsed by that platform's own parser.
export function convert(text, opts = {}) {
  const d = opts.platform && opts.platform !== "auto" ? { id: opts.platform, ranked: [], confident: true, forced: true } : detect(text, opts);
  if (!d.id) {
    return { detection: d, platform: null, result: null, findings: [{ severity: "error", title: "Could not tell which platform wrote this file", detail: "None of the seventeen readers recognised the header row. Choose the platform from the list, or open the single-platform tool for the export you have.", line: 0 }] };
  }
  const p = platform(d.id);
  const { platform: _drop, ...rest } = opts;
  const result = p.engine.validate(text, rest);
  return { detection: d, platform: p, result, findings: result.findings };
}

export const parseMapping = (id, text) => platform(id).engine.parseMapping(text);
export const mappingText = (id, mapping) => platform(id).engine.mappingText(mapping);
export const defaultMapping = (id) => platform(id).engine.defaultMapping();
export const sampleReport = (id) => platform(id).engine.sampleReport();
export const sampleBrokenReport = (id) => platform(id).engine.sampleBrokenReport();
// The deposit box takes an amount the way the reports write them ("1,234.56", "1.234,56"); in cents.
export { parseAmount } from "./engines/stripe.mjs";
export const money = gumroad.money;
export const decodeBuffer = gumroad.decodeBuffer;
export const toXeroJournalCsv = (id, j, o) => platform(id).engine.toXeroJournalCsv(j, o);
export const toQboJournalCsv = (id, j, o) => platform(id).engine.toQboJournalCsv(j, o);
export const toIif = (id, j, o) => platform(id).engine.toIif(j, o);
export const journalsCsv = (id, j, o) => platform(id).engine.journalsCsv(j, o);
export const findingsCsv = (id, r) => platform(id).engine.findingsCsv(r);
