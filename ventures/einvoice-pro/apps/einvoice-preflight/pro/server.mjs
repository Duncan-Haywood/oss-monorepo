// @ts-check
// Paid HTTP API: explained findings, safe fixes, accountant workspace, API keys, metering.
// Proprietary (see ../LICENSE, part 2). No npm dependencies (node:http; packages/billing from this repo).
//
//   node pro/server.mjs            PORT (8790), PRO_DB_FILE (SQLite database, the production store),
//                                  PRO_DATA_FILE (one JSON file, single process; memory if neither),
//                                  ADMIN_TOKEN (creates accounts), ADMIN_SERVICE_TOKEN (owner console reads,
//                                  admin.mjs; >= 32 chars), ADMIN_METRICS_TOKEN (agents: read-only,
//                                  /v1/admin/metrics only; >= 32 chars), ANTHROPIC_API_KEY + LLM_MODEL
//                                  (optional long-tail explanations), FAKE_LLM=true (offline demo),
//                                  Paid plans (dark until set, docs/BILLING.md): BILLING_PROVIDER=paddle,
//                                  BILLING_API_KEY, BILLING_WEBHOOK_SECRET, BILLING_PRICE_IDS,
//                                  CHECKOUT_SECRET, APP_URL; FAKE_EXTERNALS=true for the signed fake.
//
// Auth: `Authorization: Bearer <api key>`. Keys are shown once and stored as SHA-256 only.
// Errors: { error: { code, message } }. Lists: { items, nextCursor? }.
//
//   GET    /healthz
//   GET    /app, /app/app.js, /app/app.css, /app/workspace-lib.mjs   the accountant workspace page (pro/web/)
//   GET    /app/terms, /app/privacy, /app/dpa  the Terms of Service, Privacy Policy and Data Processing
//                                            Agreement (pro/legal/*.md); /app/de/... and /app/fr/...
//                                            serve the translations (the English text governs)
//   GET    /app/notices                      the third-party notices and licences (rule sets, code, fonts), text
//   GET    /app[/de|/fr]/impressum           the provider identification (§ 5 DDG, LCEN, GDPR Art. 27), pro/provider.mjs
//   GET    /v1/openapi.json                  -> this API as an OpenAPI 3.1 document (pro/openapi.mjs; public)
//   GET    /v1/legal                         -> {terms: {title, version, url}, privacy: {...}, dpa: {...}}   (public)
//   POST   /v1/signup                        {name, acceptTerms: true, termsVersion?} -> 201 {account, apiKey}  (public trial
//                                            sign-up; the account records the terms version accepted, and a stale
//                                            termsVersion (the page was open across a change) gets 409 terms_changed;
//                                            PUBLIC_SIGNUP=off disables it; per-IP and daily caps:
//                                            SIGNUP_PER_IP_PER_HOUR (5), SIGNUP_PER_DAY (200); TRUST_PROXY=1 reads
//                                            the client IP from the last X-Forwarded-For entry)
//   POST   /v1/admin/accounts                {name, plan?} -> 201 {account, apiKey}   (ADMIN_TOKEN)
//   POST   /v1/admin/usage/settle            {period: "YYYY-MM"} -> {period, results}   (ADMIN_TOKEN): bills a
//                                            closed month's metered usage above the minimum (billing.mjs)
//   POST   /v1/admin/digest/send             {frequency: "weekly"|"monthly", period?, limit?} -> {period, sent, more, results}
//                                            (ADMIN_TOKEN; 503 without email): the client summary email to every
//                                            account that turned it on, once per account and period (pro/digest.mjs)
//   GET    /v1/admin/metrics?days=           -> ProductAdminMetrics (packages/admin-metrics)
//   GET    /v1/admin/accounts?list=recent|trials|churn&limit=   -> AdminAccountsPage
//                                            Both also at /api/admin/*, the other products' path. Owner console
//                                            only: ADMIN_SERVICE_TOKEN (not ADMIN_TOKEN); ADMIN_METRICS_TOKEN reads
//                                            metrics only (accounts 403); every read audited (admin.mjs)
//   GET    /v1/billing/plans                 -> {available, items}                 (public: the pricing table)
//   POST   /v1/billing/webhook               Paddle notifications (signature-verified, unauthenticated)
//   GET    /v1/account                       -> {account, plan, usage, subscription, graceUntil, billing}
//   POST   /v1/billing/checkout              {plan, interval?, email, promoCode?} -> 201 {url}
//   POST   /v1/billing/portal                -> {url} (manage or cancel the subscription)
//   GET    /v1/billing/usage?period=YYYY-MM  -> the month's metered statement (plans.mjs meterStatement) and
//                                            its settlement; any plan may read it, only `api` is billed by it
//   GET    /v1/keys | POST /v1/keys {name} | DELETE /v1/keys/:id
//   POST   /v1/check?lang=de|fr|en|nl|pl&profile=&fix=1&name=&explain=0   raw body = one invoice   (1 unit)
//                                            explain=0: plain validation, the checker's own English text,
//                                            `explained: false`, never the `api` plan's explained unit;
//                                            with fix=1 it is 400 invalid (also on batches)
//   POST   /v1/view?lang=&profile=&schematron=1&name=   raw body = one invoice -> text/html, the readable
//                                            view (pro/view.mjs): every finding on its field; metered as /v1/check
//                                            (1 unit, free for a file already checked this month)
//   POST   /v1/convert?profile=          raw body = one plain PDF invoice -> the creator's draft, each value
//                                            with its source line (pro/pdf-draft.mjs; unmetered)
//   POST   /v1/convert/build?lang=        {draft, format: facturx|cii|ubl, profile: en16931|xrechnung|peppol|france}
//                                            -> {ok, filename, contentType, content (base64), totals, check}
//                                            (1 unit, by the SHA-256 of the XML); ok: false + errors, unmetered.
//                                            clientId (optional) also saves the built and checked file to that
//                                            client's history as a one-file run (+ run in the answer); a file
//                                            already built this month is not charged again, so building, then
//                                            saving, costs one unit
//   GET    /v1/clients | POST /v1/clients {name, country?, vatId?, reference?}
//   POST   /v1/clients/import?dryRun=1 {csv, update?}  -> {created, updated, skipped, errors, columns}
//          a client list from a CSV export (pro/client-import.mjs); dryRun previews, writes nothing
//   GET    /v1/clients/:id | DELETE /v1/clients/:id
//   PATCH  /v1/clients/:id {name?, country?, vatId?, reference?, size?: "large"|"small"|"micro"|""}
//          (size: the class for the client's e-invoicing start date, pro/mandate.mjs)
//   POST   /v1/clients/:id/batches?lang=&profile=&fix=1   {documents:[{name, content, encoding?}]}
//                                            -> 201 {run, results, jobs?}      (1 unit per document; jobs: final vs progress invoices, pro/progress.mjs)
//
// Metering (as the pricing page says): a unit is one invoice per month, by SHA-256 of its bytes, so
// re-checking the same file in the same month is free, and so is the same file twice in a batch.
// "Explained" is one unit per invoice per month that needed the model (rules with a built-in
// template are free); the explain step's own per-request cap bounds the calls inside one invoice.
// Headers: x-usage-documents-used/-limit, x-usage-documents-charged (units this request took),
// x-usage-explained-used/-limit; on the metered `api` plan also x-usage-amount-cents (this month so
// far, before the minimum). An invoice whose check finds errors is marked once a month
// (errorDocuments): the `api` plan's explained unit.
//
// Client upload links ("Client upload links" in pro/README.md): the firm gives a client a private link;
// the client drops its invoices there, without an account, and they land in that client's history.
//   GET    /v1/clients/:id/upload-link       -> {link: {clientId, createdAt, expiresAt, lastUsedAt} | null}
//   POST   /v1/clients/:id/upload-link       {days?: 1..365 (90)} -> 201 {link, token, path, url}: a new link,
//                                            shown once (stored as SHA-256); an earlier link stops working
//                                            With {email, lang?} the new link is also emailed to the client
//                                            (fixed text, the firm's verified address as contact): 503
//                                            email_unavailable without a mailer or UPLOAD_LINK_EMAIL=true, 409 no_email until the firm has
//                                            a confirmed sign-in address, 429 past UPLOAD_EMAILS_PER_DAY (20)
//                                            per firm; the answer adds {emailed: boolean, emailedTo}
//   DELETE /v1/clients/:id/upload-link       -> 204: the link stops working
//   GET    /app/upload, /app/upload.js       the client's upload page (pro/web/upload.html); token in the fragment
//   POST   /v1/upload/info                   {token} -> {firm, client, expiresAt, maxFiles, maxFileBytes}   (public)
//   POST   /v1/upload?lang=                  {token, documents:[{name, content, encoding?}]} -> 201 {totals, files}
//                                            (public): checked with the built-in texts only (no model, no fixes),
//                                            metered to the firm's plan like a batch, saved to the client's history
//                                            with origin "upload". Per client IP: UPLOAD_PER_IP_PER_HOUR (60).
//                                            An unknown, revoked or expired link is 404 link_invalid.
//   GET    /v1/clients/:id/history?limit=&before=      -> {items: Run[], nextCursor}
//   GET    /v1/clients/:id/runs/:runId
//   GET    /v1/dashboard?days=30&format=json|csv&lang=   -> Dashboard (pro/dashboard.mjs): every client's
//                                            status, pass rate, still-failing files and top rules over the
//                                            window, attention first; CSV is one row per client. Unmetered.
//
// Email sign-in (pro/email.mjs; off, 503 email_unavailable, unless a mailer and APP_URL are set):
//   GET    /v1/signin/options                -> {email: boolean, uploadEmail: boolean} (public)
//   POST   /v1/account/email                 {email, lang?} -> 202: a verification link (24 h) goes to the address
//   DELETE /v1/account/email                 -> 204: the account has no sign-in address any more
//   PUT    /v1/account/digest                {digest: "off"|"weekly"|"monthly", lang?} -> {digest, lang}: the client
//                                            summary email to the verified sign-in address (409 no_email without one)
//   POST   /v1/email/verify                  {token} -> {email} (public: the link may open in another browser);
//                                            409 email_in_use if another account verified it first
//   POST   /v1/signin/email                  {email, lang?} -> 202 {sent: true} whatever the address (no account
//                                            enumeration); a link (15 min, once) goes only to a verified address.
//                                            Caps: per client IP, and 3 links an hour / 10 a day per address
//   POST   /v1/signin/redeem                 {token} -> 201 {account, apiKey}: a new key named "email sign-in";
//                                            at the plan's key limit it replaces the oldest earlier "email sign-in"
//                                            key, or, with none, is the one key allowed over the limit (recovery)
// Links carry the token in the URL fragment (`/app#signin=...`), which browsers never send to a server
// or a Referer, and only the POST uses it, so a mail scanner that opens the link cannot.
import { impressumPage, providerGaps } from "./provider.mjs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { generateFacturX } from "../facturx-pdf.mjs";
import { generateInvoice } from "../generate.mjs";
import { inspectInvoiceSource, isBlocking } from "../report.mjs";
import { AdminError, adminRead } from "./admin.mjs";
import { readAppFile, readAppText } from "./app-files.mjs";
import { BillingError, createBilling } from "./billing.mjs";
import { checkInvoice, sha256 } from "./check.mjs";
import { dashboardCsv, dashboardDays, dashboardFor } from "./dashboard.mjs";
import { digestFrequency, digestLang, sendDigests, validPeriod } from "./digest.mjs";
import { mailerFromEnv, message, normalizeEmail, uploadLinkMessage } from "./email.mjs";
import { loadLegal } from "./legal.mjs";
import { loadLlmFromEnv } from "./llm.mjs";
import { MAX_CSV_BYTES, matchClients, parseClientCsv } from "./client-import.mjs";
import { clientSize } from "./mandate.mjs";
import { openApiDocument } from "./openapi.mjs";
import { draftFromPdf } from "./pdf-draft.mjs";
import { reconcileJobs, runJobsOf } from "./progress.mjs";
import { meterStatement, periodOf, PLANS } from "./plans.mjs";
import { openSqliteStore } from "./sql-store.mjs";
import { FileStore, MemoryStore } from "./store.mjs";
import { renderInvoiceView, VIEW_CSP } from "./view.mjs";

const MAX_BODY = 30 * 1024 * 1024;
const MAX_BATCH = 50;
const MAX_FILE = 1_048_576;
/** One request from a client's upload link: fewer files than a batch, so a page posts in small steps. */
export const MAX_UPLOAD_FILES = 20;
const UPLOAD_DAYS_DEFAULT = 90;
const UPLOAD_DAYS_MAX = 365;
/** A plain PDF for the converter: letterhead logos make these bigger than an XML invoice. */
const MAX_PDF = 5 * 1_048_576;
const MAX_WEBHOOK = 256 * 1024;
const VERIFY_TTL_MS = 24 * 3_600_000;
const SIGNIN_TTL_MS = 15 * 60_000;
const LINKS_PER_ADDRESS_PER_HOUR = 3;
const LINKS_PER_ADDRESS_PER_DAY = 10;
/** The name of a key made by an email sign-in; at the key limit the oldest such key is replaced. */
export const EMAIL_KEY_NAME = "email sign-in";

/** The workspace page's files, read once on first use (pro/app-files.mjs: the disk, or a Worker's embedded copy). */
const WEB_FILES = [
  ["/app", "index.html", "text/html; charset=utf-8"],
  ["/app/app.js", "app.js", "text/javascript; charset=utf-8"],
  ["/app/workspace-lib.mjs", "workspace-lib.mjs", "text/javascript; charset=utf-8"],
  ["/app/app.css", "app.css", "text/css; charset=utf-8"],
  ["/app/upload", "upload.html", "text/html; charset=utf-8"],
  ["/app/upload.js", "upload.js", "text/javascript; charset=utf-8"],
];
/** @type {Record<string, { type: string, body: Buffer, etag: string }> | null} */
let webCache = null;
const web = () =>
  (webCache ??= Object.fromEntries(
    WEB_FILES.map(([path, file, type]) => {
      const bytes = readAppFile(`pro/web/${file}`);
      if (!bytes) throw new Error(`missing pro/web/${file}`);
      const body = Buffer.from(bytes);
      // Weak, because Cloudflare weakens a strong ETag when it compresses the body; the browser then
      // revalidates with If-None-Match and gets a 304 instead of the whole file again (no-cache alone
      // re-sent all ~150 kB on every visit; docs/history/einvoice-pro-app-revisit-perf-2026-11-29.md).
      return [path, { type, body, etag: `W/"${createHash("sha256").update(body).digest("base64url").slice(0, 22)}"` }];
    }),
  ));
/**
 * True when an If-None-Match header names this ETag (weak comparison, RFC 9110 13.1.2).
 * @param {string | string[] | undefined} header @param {string} etag
 */
export const etagMatches = (header, etag) => {
  if (typeof header !== "string") return false;
  const bare = etag.replace(/^W\//, "");
  return header.split(",").some((t) => {
    const v = t.trim();
    return v === "*" || v.replace(/^W\//, "") === bare;
  });
};
/** The notices and licences of the third-party rule sets, code and fonts the Service runs, in the order shown. */
export const NOTICE_FILES = ["plain/NOTICE.txt", "plain/fontoxpath.LICENSE.txt", "plain/xspattern.LICENSE.txt", "plain/prsc.LICENSE.txt", "fonts/OFL.txt"];
/** Rule sets a host may leave out (worker/build.mjs EXCLUDED); the notices page says which are not run. */
const OPTIONAL_SETS = [["plain/cius-hr-ubl.json", "Croatia's HR-CIUS rules"], ["plain/zatca-ksa-ubl.json", "ZATCA's rules"]];
/**
 * GET /app/notices: the attribution the rule sets' licences ask for (EUPL-1.2 and MPL-2.0 count use over
 * a network; Apache-2.0, MIT and the OFL ask for their notices), with a line on the sets this host leaves out.
 */
export function noticesText() {
  const left = OPTIONAL_SETS.filter(([f]) => readAppFile(f) === null).map(([, what]) => what);
  const head = [
    "Third-party notices: E-invoice Fix & Explain (Maris Stella Labs LLC)",
    "",
    "The checks run the official e-invoicing rules below, unmodified, compiled from their published Schematron.",
    "Each file's source and licence follow. The rule files themselves are published with this product's source code.",
    ...(left.length ? ["", `Not run on this host: ${left.join(" and ")}. A file that names them is reported as not checked.`] : []),
  ];
  const parts = NOTICE_FILES.map((f) => {
    const text = readAppText(f);
    return text === null ? null : `\n==== ${f} ====\n\n${text.trim()}\n`;
  }).filter(Boolean);
  return `${head.join("\n")}\n${parts.join("")}`;
}

/** @type {ReturnType<typeof loadLegal> | null} */
let legalCache = null;
/** The Terms and Privacy Policy (pro/legal/*.md), rendered once; sign-up records the terms version. */
const legal = () => (legalCache ??= loadLegal());
/** Same-origin only: no inline script, no third-party anything, no framing. */
const WEB_CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

/**
 * At most `max` events per key in any 24 hours (sliding), in memory like `signupLimiter`.
 * @param {number} max @param {() => Date} now
 */
export function dailyCap(max, now) {
  /** @type {Map<string, number[]>} */
  const byKey = new Map();
  return {
    /** @param {string} key @returns {boolean} true when the event is allowed (and counted) */
    take(key) {
      const t = now().getTime();
      const mine = (byKey.get(key) ?? []).filter((x) => t - x < 86_400_000);
      if (mine.length >= max) return false;
      mine.push(t);
      byKey.set(key, mine);
      if (byKey.size > 10_000) for (const [k, v] of byKey) if (!v.some((x) => t - x < 86_400_000)) byKey.delete(k);
      return true;
    },
  };
}

/**
 * Sliding-window caps on public sign-up, per client IP and per day for the whole process. In
 * memory (one process, `docs/HOSTING.md`); a restart resets them, which only loosens the cap.
 * @param {{ perIpPerHour: number, perDay: number, now: () => Date }} opts
 */
export function signupLimiter(opts) {
  /** @type {Map<string, number[]>} */
  const byIp = new Map();
  /** @type {number[]} */
  let all = [];
  return {
    /** @param {string} ip @returns {"ok" | "ip" | "day"} */
    take(ip) {
      const t = opts.now().getTime();
      all = all.filter((x) => t - x < 86_400_000);
      const mine = (byIp.get(ip) ?? []).filter((x) => t - x < 3_600_000);
      if (mine.length >= opts.perIpPerHour) return "ip";
      if (all.length >= opts.perDay) return "day";
      mine.push(t);
      all.push(t);
      byIp.set(ip, mine);
      if (byIp.size > 10_000) for (const [k, v] of byIp) if (!v.some((x) => t - x < 3_600_000)) byIp.delete(k);
      return "ok";
    },
  };
}

class HttpError extends Error {
  /** @param {number} status @param {string} code @param {string} message */
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** @param {string} secret */
export const hashKey = (secret) => createHash("sha256").update(secret).digest("hex");

export function generateApiKey() {
  const secret = `epk_${randomBytes(24).toString("base64url")}`;
  return { secret, prefix: secret.slice(0, 12), hash: hashKey(secret) };
}

/** @param {string} a @param {string} b */
function sameSecret(a, b) {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

/** @param {import("node:http").IncomingMessage} req @param {number} [max] @returns {Promise<Buffer>} */
async function readBody(req, max = MAX_BODY) {
  /** @type {Buffer[]} */
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new HttpError(413, "too_large", `Body exceeds ${max} bytes.`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** @param {Buffer} body */
function json(body) {
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    throw new HttpError(400, "bad_json", "Body is not valid JSON.");
  }
}

/** @param {unknown} v @param {number} max */
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** A client's size class (pro/mandate.mjs): "large", "small", "micro", or "" (not set); anything else is refused. @param {unknown} v */
function sizeOf(v) {
  if (v === undefined || v === null || v === "") return "";
  const s = clientSize(v);
  if (!s) throw new HttpError(400, "invalid", 'size must be "large", "small", "micro" or "".');
  return s;
}

/** @param {string} name @param {Buffer} bytes @returns {string | Uint8Array} */
function invoiceSource(name, bytes) {
  const isPdf = /\.pdf$/i.test(name) || bytes.subarray(0, 5).toString("latin1") === "%PDF-";
  return isPdf ? new Uint8Array(bytes) : bytes.toString("utf8");
}

const BUILD_FORMATS = ["facturx", "cii", "ubl"];
// The profiles the convert screen builds with; France since 2026-11-30 (the creator's BR-FR fields,
// ported from the free edition, port-generate-creator).
const CONVERT_PROFILES = ["en16931", "xrechnung", "peppol", "france"];

/** The generator's two PDF fonts (fonts/*.ttf), read once: the disk on Node, the embedded copy in a Worker. */
let fontCache = /** @type {{ regular: Uint8Array, bold: Uint8Array } | null} */ (null);
function pdfFonts() {
  if (fontCache) return fontCache;
  const regular = readAppFile("fonts/PreflightSans-Regular.ttf");
  const bold = readAppFile("fonts/PreflightSans-Bold.ttf");
  if (!regular || !bold) throw new Error("missing fonts/PreflightSans-*.ttf");
  return (fontCache = { regular, bold });
}

/**
 * A confirmed draft to an e-invoice file: Factur-X / ZUGFeRD PDF (CII inside), CII or UBL XML.
 * @param {Record<string, unknown>} draft @param {string} format @param {string} profile @param {Date} date
 * @returns {{ ok: boolean, errors: any[], warnings: any[], totals?: any, xml: string, pdf?: Uint8Array, filename: string }}
 */
export function buildEinvoice(draft, format, profile, date) {
  if (format === "facturx") {
    const fx = generateFacturX(draft, { profile, fonts: pdfFonts(), date });
    return { ok: fx.ok, errors: fx.errors, warnings: fx.warnings, totals: fx.totals, xml: fx.xml ?? "", pdf: fx.pdf, filename: fx.filename ?? "" };
  }
  const made = generateInvoice(draft, { format, profile });
  return { ok: made.ok, errors: made.errors, warnings: made.warnings, totals: made.totals, xml: made.xml ?? "", filename: made.filename ?? "" };
}

/**
 * The batch's construction jobs: each final invoice (876, 877) against the progress invoices it
 * settles. A file the parser cannot read takes no part.
 * @param {Array<{ name: string, source: string | Uint8Array }>} inputs @param {string | undefined} lang
 */
async function jobsOf(inputs, lang) {
  const docs = [];
  for (const input of inputs) {
    let invoice = null;
    try {
      invoice = (await inspectInvoiceSource(input.name, input.source)).invoice;
    } catch {
      /* unreadable: the check already says why */
    }
    docs.push({ file: input.name, invoice });
  }
  return reconcileJobs(docs, { lang });
}

/** @param {any} result @returns {import("./store.mjs").RunFile} */
function runFileOf(result) {
  const applied = result.fixes?.applied ?? [];
  return {
    file: result.file,
    sha256: result.sha256,
    bytes: result.bytes,
    status: result.status,
    rules: [...new Set((result.findings ?? []).map((/** @type {{rule: string}} */ f) => f.rule))],
    blocking: (result.findings ?? []).filter((/** @type {any} */ f) => isBlocking(f)).length,
    fixesApplied: applied.map((/** @type {{id: string}} */ a) => a.id),
    fixedSha256: applied.length ? result.fixes.sha256 : null,
    fixedStatus: applied.length ? result.fixes.revalidation.status : null,
  };
}

/**
 * The history entry for an e-invoice built on the convert screen: a one-file run like a batch's,
 * marked as converted, with the SHA-256 of its XML as well as of the file (a Factur-X PDF carries
 * its creation time, so the same invoice rebuilt has a new file hash but the same XML hash).
 * Hashes and rule ids only, as for batches: no invoice content is kept.
 * @param {string} clientId @param {any} check @param {{ format: string, xmlSha256: string }} made
 */
export function convertRunOf(clientId, check, made) {
  const file = { ...runFileOf(check), origin: "convert", format: made.format, xmlSha256: made.xmlSha256 };
  return {
    clientId,
    lang: check.lang ?? "en",
    profile: check.profile ?? "",
    totals: { files: 1, passed: file.status === "pass" ? 1 : 0, failed: file.status === "pass" ? 0 : 1, fixable: 0 },
    files: [file],
  };
}

/** A WHATWG Request for the billing package's webhook parser, from a Node request and its raw body. @param {import("node:http").IncomingMessage} req @param {Buffer} body */
function webRequest(req, body) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === "string") headers.set(k, v);
    else if (Array.isArray(v)) for (const x of v) headers.append(k, x);
  }
  return new Request("http://localhost/v1/billing/webhook", { method: "POST", headers, body: new Uint8Array(body) });
}

/** A random link token and its stored SHA-256. */
function generateLinkToken() {
  const secret = randomBytes(32).toString("base64url");
  return { secret, hash: hashKey(secret) };
}

/**
 * @param {{ store?: MemoryStore | import("./sql-store.mjs").SqlStore, llm?: import("./llm.mjs").Llm | null, env?: Record<string, string | undefined>, now?: () => Date,
 *   billing?: ReturnType<typeof createBilling>, mailer?: import("./email.mjs").Mailer | null }} [deps]
 */
export function createProHandler(deps = {}) {
  const env = deps.env ?? {};
  const store = deps.store ?? new MemoryStore();
  const llm = deps.llm ?? null;
  const now = deps.now ?? (() => new Date());
  const billing = deps.billing ?? createBilling({ env, store, now });
  const mailer = deps.mailer === undefined ? mailerFromEnv(env) : deps.mailer;
  /** Links are built from APP_URL only, never from the request's Host header. */
  const appUrl = /^https?:\/\/[^\s/?#]+$/.test((env.APP_URL ?? "").replace(/\/+$/, "")) ? (env.APP_URL ?? "").replace(/\/+$/, "") : "";
  const emailOn = Boolean(mailer && appUrl);
  /**
   * Upload links emailed to clients: off unless UPLOAD_LINK_EMAIL=true. The client's address is the
   * firm's personal data, so the mail provider becomes a sub-processor under the DPA, which promises
   * 30 days' notice first (legal/dpa.md 4.2); README, "Emailing the link", says when to switch it on.
   */
  const uploadEmailOn = emailOn && env.UPLOAD_LINK_EMAIL === "true";
  /** @type {Map<string, any>} explanation cache shared across tenants: keyed by rule text only */
  const cache = new Map();
  const cacheSet = cache.set.bind(cache);
  /** @type {import("./explain.mjs").ExplainCache} */
  const boundedCache = {
    get: (k) => cache.get(k),
    set: (k, v) => {
      const oldest = cache.keys().next().value;
      if (cache.size > 5000 && oldest !== undefined) cache.delete(oldest);
      return cacheSet(k, v);
    },
  };

  const signups = signupLimiter({
    perIpPerHour: Number(env.SIGNUP_PER_IP_PER_HOUR) || 5,
    perDay: Number(env.SIGNUP_PER_DAY) || 200,
    now,
  });
  /** Public link requests (sign-in and verification sends), per client IP and per day. */
  const linkRequests = signupLimiter({ perIpPerHour: 10, perDay: 1000, now });
  /** Upload links emailed to clients, per firm per day: a firm's own mail, not a way to send spam. */
  const uploadEmails = dailyCap(Number(env.UPLOAD_EMAILS_PER_DAY) || 20, now);
  /** Public upload-link requests (info and uploads), per client IP and per day for the process. */
  const uploadRequests = signupLimiter({ perIpPerHour: Number(env.UPLOAD_PER_IP_PER_HOUR) || 60, perDay: Number(env.UPLOAD_PER_DAY) || 20_000, now });

  /**
   * The upload link a public request names, with its account and client; 404 for anything that is
   * not a live link (unknown, revoked, expired, or a client since deleted), always the same answer.
   * @param {import("node:http").IncomingMessage} req @param {unknown} token
   */
  async function uploadTarget(req, token) {
    const verdict = uploadRequests.take(clientIp(req));
    if (verdict !== "ok") throw new HttpError(429, "rate_limited", "Too many uploads from this address; try again later.");
    const secret = typeof token === "string" && /^[\w-]{40,64}$/.test(token) ? token : null;
    const invalid = new HttpError(404, "link_invalid", "This upload link is not valid any more. Ask your accountant for a new one.");
    if (!secret) throw invalid;
    const link = await store.findUploadLinkByHash(hashKey(secret));
    if (!link) throw invalid;
    const account = await store.getAccount(link.accountId);
    const client = account ? await store.getClient(account.id, link.clientId) : null;
    if (!account || !client) throw invalid;
    return { link, account, client };
  }

  function requireEmail() {
    if (!emailOn) throw new HttpError(503, "email_unavailable", "Email sign-in is not set up on this server; sign in with an API key.");
  }

  /**
   * Create a one-time link for `email` and send it, unless the address is over its caps. The
   * send is not awaited, so the answer takes about as long whether or not a message goes out.
   * @param {import("./store.mjs").Account} account @param {"verify" | "signin"} kind @param {string} email @param {unknown} lang
   */
  async function sendLink(account, kind, email, lang) {
    const t = now().getTime();
    const hour = await store.countEmailTokensSince(email, new Date(t - 3_600_000).toISOString());
    const day = await store.countEmailTokensSince(email, new Date(t - 86_400_000).toISOString());
    if (hour >= LINKS_PER_ADDRESS_PER_HOUR || day >= LINKS_PER_ADDRESS_PER_DAY) return false;
    const tok = generateLinkToken();
    const ttl = kind === "verify" ? VERIFY_TTL_MS : SIGNIN_TTL_MS;
    await store.createEmailToken(account.id, { kind, email, hash: tok.hash, expiresAt: new Date(t + ttl).toISOString() });
    const link = `${appUrl}/app#${kind}=${tok.secret}`;
    const msg = message(kind, lang, { firm: account.name, link });
    mailer?.send({ to: email, ...msg }).catch((e) => console.error("einvoice-pro: email send failed", e instanceof Error ? e.message.slice(0, 200) : "unknown"));
    return true;
  }

  /** @param {unknown} v */
  const linkToken = (v) => (typeof v === "string" && /^[\w-]{20,100}$/.test(v) ? v : null);

  /** @param {import("node:http").IncomingMessage} req */
  function clientIp(req) {
    if (env.TRUST_PROXY === "1") {
      const xff = String(req.headers["x-forwarded-for"] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      if (xff.length) return xff[xff.length - 1];
    }
    return req.socket.remoteAddress ?? "unknown";
  }

  /** @param {import("node:http").IncomingMessage} req */
  async function authenticate(req) {
    const m = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "");
    if (!m) throw new HttpError(401, "unauthorized", "Send Authorization: Bearer <api key>.");
    const key = await store.findActiveApiKeyByHash(hashKey(m[1]));
    if (!key) throw new HttpError(401, "unauthorized", "Unknown or revoked API key.");
    const account = await store.getAccount(key.accountId);
    if (!account) throw new HttpError(401, "unauthorized", "Unknown account.");
    return { account, key };
  }

  /**
   * Meter the invoices (once per hash per month), run the work, and unmeter what this request
   * metered if the work throws before any result is produced.
   * @template T @param {import("./store.mjs").Account} account @param {import("./plans.mjs").Plan} plan @param {string[]} hashes @param {() => Promise<T>} work
   * @returns {Promise<{ value: T, charged: number }>}
   */
  async function metered(account, plan, hashes, work) {
    const period = periodOf(now());
    const r = await store.meterDocuments(account.id, period, hashes, plan.documentsPerMonth);
    if (!r.ok) {
      const remain = Math.max(0, plan.documentsPerMonth - r.used);
      throw new HttpError(
        429,
        "quota_exceeded",
        `This request has invoices not yet checked this month that need more than the ${remain} of ${plan.documentsPerMonth} remaining. Invoices already checked this month are free to re-check.`,
      );
    }
    try {
      return { value: await work(), charged: r.added.length };
    } catch (e) {
      await store.unmeterDocuments(account.id, period, r.added);
      throw e;
    }
  }

  /**
   * The model is offered only while the account's monthly "explained" budget lasts. That budget
   * counts invoices, not calls: the first call for an invoice this month takes one unit and the
   * rest for it are free. Returns a per-invoice factory; once the budget refuses, the rest of
   * the request gets the checker's own text.
   * @param {import("./store.mjs").Account} account @param {import("./plans.mjs").Plan} plan
   * @returns {(invoiceSha256: string) => { llm: import("./llm.mjs").Llm | null, onLlmCall: () => void }}
   */
  function llmFor(account, plan) {
    if (!llm) return () => ({ llm: null, onLlmCall: () => {} });
    const period = periodOf(now());
    const limit = plan.llmExplanationsPerMonth;
    let blocked = false;
    return (invoiceSha256) => {
      let paid = false;
      /** @type {import("./llm.mjs").Llm} */
      const gated = {
        async complete(req) {
          if (blocked) throw new Error("explanation budget used up");
          if (!paid) {
            const r = await store.meterExplained(account.id, period, invoiceSha256, limit);
            if (!r.ok) {
              blocked = true;
              throw new Error("explanation budget used up");
            }
            paid = true;
          }
          return llm.complete(req);
        },
      };
      return { llm: gated, onLlmCall: () => {} };
    };
  }

  /** @param {URL} url */
  const checkOptions = (url) => ({
    lang: url.searchParams.get("lang") ?? "en",
    profile: url.searchParams.get("profile") ?? "",
    fix: url.searchParams.get("fix") === "1" || url.searchParams.get("fix") === "true",
    schematron: url.searchParams.get("schematron") === "1",
    // explain=0: plain validation, billed on the `api` plan at the validation rate even when the
    // file has errors (no explanations, no fixes: those are the explained unit).
    explain: !["0", "false"].includes(url.searchParams.get("explain") ?? ""),
  });

  /** @param {URL} url */
  function checkOptionsFor(url) {
    const o = checkOptions(url);
    if (!o.explain && o.fix) throw new HttpError(400, "invalid", "fix=1 needs explanations; drop explain=0 to get safe fixes.");
    return o;
  }

  /**
   * Invoices whose check found errors, once each a month (the metered plan's explained unit). A
   * plain check (explain=0, `explained: false`) is not marked: it stays a validation unit, and a
   * later explained check of the same file that month marks it then.
   * @param {import("./store.mjs").Account} account @param {[hash: string, result: { status: string, explained?: boolean }][]} checked
   */
  async function markErrors(account, checked) {
    const failed = checked.filter(([, r]) => r.status !== "pass" && r.explained !== false).map(([hash]) => hash);
    if (failed.length) await store.markDocumentsWithErrors(account.id, periodOf(now()), failed);
  }

  /** @param {import("./store.mjs").Account} account @param {import("./plans.mjs").Plan} plan @param {number} charged */
  async function usageHeaders(account, plan, charged) {
    const u = await store.getUsage(account.id, periodOf(now()));
    return {
      ...(plan.metered ? { "x-usage-amount-cents": String(meterStatement(u).usageCents) } : {}),
      "x-usage-documents-used": String(u.documents),
      "x-usage-documents-limit": String(plan.documentsPerMonth),
      "x-usage-documents-charged": String(charged),
      "x-usage-explained-used": String(u.llmExplanations),
      "x-usage-explained-limit": String(plan.llmExplanationsPerMonth),
    };
  }

  /** @param {import("node:http").IncomingMessage} req @param {URL} url */
  async function route(req, url) {
    const method = req.method ?? "GET";
    const p = url.pathname.replace(/\/+$/, "") || "/";
    let m;

    if (method === "GET" && p === "/healthz") return { status: 200, body: { ok: true } };

    if (method === "GET" && (p === "/" || p === "/app/index.html")) return { status: 302, body: null, headers: { location: "/app" } };
    const LEGAL = legal();
    const WEB = web();
    if (method === "GET" && (m = /^\/app\/(?:(de|fr)\/)?(terms|privacy|dpa)$/.exec(p))) {
      const doc = LEGAL[/** @type {import("./legal.mjs").LegalKey} */ (m[2])];
      const shown = m[1] ? doc.translations[/** @type {import("./legal.mjs").LegalLang} */ (m[1])] : doc;
      // No current translation (left behind by a change to the English text): the English page.
      if (!shown) return { status: 302, body: null, headers: { location: `/app/${m[2]}` } };
      return {
        status: 200,
        raw: Buffer.from(shown.page),
        headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": WEB_CSP, "referrer-policy": "no-referrer", "cache-control": "no-cache" },
      };
    }
    if (method === "GET" && (m = /^\/app\/(?:(de|fr)\/)?impressum$/.exec(p))) {
      return {
        status: 200,
        raw: Buffer.from(impressumPage(/** @type {"de" | "fr"} */ (m[1]) ?? "en")),
        headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": WEB_CSP, "referrer-policy": "no-referrer", "cache-control": "no-cache" },
      };
    }
    if (method === "GET" && p === "/app/notices") {
      return {
        status: 200,
        raw: Buffer.from(noticesText()),
        headers: { "content-type": "text/plain; charset=utf-8", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-cache" },
      };
    }
    if (method === "GET" && p === "/v1/openapi.json") {
      // The API reference for vendors' client generators (pro/openapi.mjs); public, no secrets.
      const doc = openApiDocument({ convertProfiles: CONVERT_PROFILES, buildFormats: BUILD_FORMATS, maxBatch: MAX_BATCH, maxFile: MAX_FILE, maxPdf: MAX_PDF });
      return { status: 200, body: doc, headers: { "cache-control": "public, max-age=300", "access-control-allow-origin": "*" } };
    }
    if (method === "GET" && p === "/v1/legal") {
      const meta = (/** @type {import("./legal.mjs").LegalKey} */ k) => ({
        title: LEGAL[k].title,
        version: LEGAL[k].version,
        url: `/app/${k}`,
        // Convenience translations; the English text at `url` governs.
        translations: Object.fromEntries(Object.entries(LEGAL[k].translations).map(([lang, d]) => [lang, { title: d.title, url: `/app/${lang}/${k}` }])),
      });
      const gaps = providerGaps();
      return {
        status: 200,
        body: {
          terms: meta("terms"),
          privacy: meta("privacy"),
          dpa: meta("dpa"),
          impressum: { url: "/app/impressum", translations: { de: { url: "/app/de/impressum" }, fr: { url: "/app/fr/impressum" } }, complete: gaps.length === 0, missing: gaps },
        },
      };
    }
    if (method === "GET" && WEB[p]) {
      const f = WEB[p];
      const headers = { "content-type": f.type, "content-security-policy": WEB_CSP, "referrer-policy": "no-referrer", "cache-control": "no-cache", etag: f.etag };
      if (etagMatches(req.headers["if-none-match"], f.etag)) return { status: 304, raw: Buffer.alloc(0), headers };
      return { status: 200, raw: f.body, headers };
    }

    if (method === "POST" && p === "/v1/signup") {
      if (env.PUBLIC_SIGNUP === "off") throw new HttpError(403, "signup_closed", "Sign-up is closed on this server.");
      // A production host takes no sign-ups until the provider identification is complete (§ 5 DDG,
      // GDPR Art. 27; docs/LAUNCH-REVIEW.md section 4). PROVIDER_CHECK=off is for tests only.
      if (env.APP_ENV === "production" && env.PROVIDER_CHECK !== "off" && providerGaps().length)
        throw new HttpError(403, "signup_closed", "Trial sign-ups open once the provider identification at /app/impressum is complete.");
      const body = json(await readBody(req, 4096));
      const name = text(body.name, 200);
      if (!name) throw new HttpError(400, "invalid", "name is required.");
      if (body.acceptTerms !== true) throw new HttpError(400, "invalid", "acceptTerms must be true.");
      if (body.termsVersion !== undefined && body.termsVersion !== LEGAL.terms.version)
        throw new HttpError(409, "terms_changed", `The Terms changed (version ${LEGAL.terms.version}); read /app/terms and accept again.`);
      const verdict = signups.take(clientIp(req));
      if (verdict !== "ok")
        throw new HttpError(429, "signup_limited", verdict === "ip" ? "Too many sign-ups from this address; try again in an hour." : "Sign-up is busy today; try again tomorrow.");
      const account = await store.createAccount({ name, plan: "trial", termsVersion: LEGAL.terms.version });
      const k = generateApiKey();
      await store.createApiKey(account.id, { name: "default", prefix: k.prefix, hash: k.hash });
      return { status: 201, body: { account, apiKey: k.secret } };
    }

    if (method === "GET" && p === "/v1/signin/options") return { status: 200, body: { email: emailOn, uploadEmail: uploadEmailOn } };

    if (method === "POST" && p === "/v1/signin/email") {
      requireEmail();
      const body = json(await readBody(req, 4096));
      const email = normalizeEmail(body.email);
      if (!email) throw new HttpError(400, "invalid", "email must be one email address.");
      if (linkRequests.take(clientIp(req)) !== "ok") throw new HttpError(429, "rate_limited", "Too many requests from this address; try again in an hour.");
      const account = await store.findAccountByEmail(email);
      if (account) await sendLink(account, "signin", email, body.lang);
      return { status: 202, body: { sent: true } };
    }

    if (method === "POST" && p === "/v1/signin/redeem") {
      requireEmail();
      const body = json(await readBody(req, 4096));
      const secret = linkToken(body.token);
      const tok = secret ? await store.consumeEmailToken("signin", hashKey(secret)) : null;
      const account = tok ? await store.getAccount(tok.accountId) : null;
      // the address must still be the account's: removing or changing it cancels links already sent
      if (!tok || !account || account.email !== tok.email) throw new HttpError(400, "invalid_link", "This sign-in link has expired or was already used. Ask for a new one.");
      const ent = await billing.entitlement(account);
      const keys = await store.listApiKeys(account.id);
      if (keys.length >= ent.plan.apiKeys) {
        const oldest = keys.filter((k) => k.name === EMAIL_KEY_NAME).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))[0];
        if (oldest) await store.revokeApiKey(account.id, oldest.id);
      }
      const k = generateApiKey();
      await store.createApiKey(account.id, { name: EMAIL_KEY_NAME, prefix: k.prefix, hash: k.hash });
      return { status: 201, body: { account, apiKey: k.secret } };
    }

    if (method === "POST" && p === "/v1/email/verify") {
      requireEmail();
      const body = json(await readBody(req, 4096));
      const secret = linkToken(body.token);
      const tok = secret ? await store.consumeEmailToken("verify", hashKey(secret)) : null;
      if (!tok) throw new HttpError(400, "invalid_link", "This confirmation link has expired or was already used. Ask for a new one in the workspace.");
      const r = await store.setAccountEmail(tok.accountId, tok.email);
      if (r === "taken") throw new HttpError(409, "email_in_use", "Another workspace account already signs in with this address.");
      if (r !== "ok") throw new HttpError(400, "invalid_link", "This confirmation link is no longer valid.");
      return { status: 200, body: { email: tok.email } };
    }

    if (method === "GET" && p === "/v1/billing/plans") {
      return { status: 200, body: { available: billing.available, items: billing.plans() } };
    }
    if (method === "POST" && p === "/v1/billing/webhook") {
      return billing.webhook(webRequest(req, await readBody(req, MAX_WEBHOOK)));
    }

    if (method === "GET" && (m = /^\/(?:v1|api)\/admin\/(metrics|accounts)$/.exec(p))) {
      const what = m[1] === "metrics" ? "metrics" : "accounts";
      return { status: 200, body: await adminRead(what, url, req.headers.authorization, { store, env, now }) };
    }

    if (method === "POST" && p === "/v1/admin/accounts") {
      const admin = env.ADMIN_TOKEN;
      const given = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1] ?? "";
      if (!admin || !given || !sameSecret(given, admin)) throw new HttpError(401, "unauthorized", "Admin token required.");
      const body = json(await readBody(req));
      const name = text(body.name, 200);
      if (!name) throw new HttpError(400, "invalid", "name is required.");
      const plan = Object.hasOwn(PLANS, body.plan) ? body.plan : "trial";
      const account = await store.createAccount({ name, plan });
      const k = generateApiKey();
      await store.createApiKey(account.id, { name: "default", prefix: k.prefix, hash: k.hash });
      return { status: 201, body: { account, apiKey: k.secret } };
    }

    if (method === "POST" && p === "/v1/admin/usage/settle") {
      const admin = env.ADMIN_TOKEN;
      const given = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1] ?? "";
      if (!admin || !given || !sameSecret(given, admin)) throw new HttpError(401, "unauthorized", "Admin token required.");
      const body = json(await readBody(req, 4096));
      return { status: 200, body: await billing.settleUsage(typeof body.period === "string" ? body.period : "") };
    }

    if (method === "POST" && p === "/v1/admin/digest/send") {
      const admin = env.ADMIN_TOKEN;
      const given = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1] ?? "";
      if (!admin || !given || !sameSecret(given, admin)) throw new HttpError(401, "unauthorized", "Admin token required.");
      requireEmail();
      const body = json(await readBody(req, 4096));
      const frequency = body.frequency === "weekly" || body.frequency === "monthly" ? body.frequency : null;
      if (!frequency) throw new HttpError(400, "invalid", 'frequency must be "weekly" or "monthly".');
      if (body.period !== undefined && !validPeriod(body.period, frequency))
        throw new HttpError(400, "invalid", frequency === "weekly" ? "period must be YYYY-Www." : "period must be YYYY-MM.");
      const result = await sendDigests({
        store,
        mailer: /** @type {import("./email.mjs").Mailer} */ (mailer),
        appUrl,
        now,
        frequency,
        period: body.period,
        limit: typeof body.limit === "number" ? body.limit : undefined,
      });
      return { status: 200, body: result };
    }

    if (method === "POST" && p === "/v1/upload/info") {
      const body = json(await readBody(req, 4096));
      const { link, account: firm, client } = await uploadTarget(req, body.token);
      // The firm's name and the client's: the person holding the link is that client, and needs to
      // see it is the right one. Nothing else about the firm or its other clients.
      return { status: 200, body: { firm: firm.name, client: client.name, expiresAt: link.expiresAt, maxFiles: MAX_UPLOAD_FILES, maxFileBytes: MAX_FILE } };
    }
    if (method === "POST" && p === "/v1/upload") {
      const body = json(await readBody(req, MAX_UPLOAD_FILES * MAX_FILE * 1.4 + 4096));
      const { account: firm, client } = await uploadTarget(req, body.token);
      const docs = Array.isArray(body.documents) ? body.documents : null;
      if (!docs || !docs.length) throw new HttpError(400, "invalid", "documents must be a non-empty list.");
      if (docs.length > MAX_UPLOAD_FILES) throw new HttpError(400, "invalid", `Send at most ${MAX_UPLOAD_FILES} files at a time.`);
      const inputs = docs.map((/** @type {any} */ d, /** @type {number} */ i) => {
        const name = text(d?.name, 200) || `invoice-${i + 1}.xml`;
        if (typeof d?.content !== "string") throw new HttpError(400, "invalid", `documents[${i}].content must be a string.`);
        const bytes = d.encoding === "base64" ? Buffer.from(d.content, "base64") : Buffer.from(d.content, "utf8");
        if (bytes.length > MAX_FILE) throw new HttpError(413, "too_large", `${name} exceeds ${MAX_FILE} bytes.`);
        return { name, source: invoiceSource(name, bytes) };
      });
      const firmPlan = (await billing.entitlement(firm)).plan;
      // Built-in explanation texts only: an upload never spends the firm's model budget, and the
      // accountant applies fixes, not the client.
      const opts = { ...checkOptions(url), fix: false, explain: true, cache: boundedCache, llm: null };
      const hashes = inputs.map((input) => sha256(input.source));
      let checked;
      try {
        checked = await metered(firm, firmPlan, hashes, async () => {
          const out = [];
          for (const input of inputs) out.push(await checkInvoice(input, opts));
          return out;
        });
      } catch (e) {
        // The firm's numbers are its own business: the client is told only to ask.
        if (e instanceof HttpError && e.code === "quota_exceeded")
          throw new HttpError(429, "quota_exceeded", "Your accountant's monthly allowance is used up. Please tell your accountant; files already sent are kept.");
        throw e;
      }
      const results = checked.value;
      await markErrors(firm, results.map((r, i) => [hashes[i], r]));
      const files = results.map((r) => ({ ...runFileOf(r), origin: "upload" }));
      const jobs = await jobsOf(inputs, results[0]?.lang);
      await store.addRun(firm.id, {
        clientId: client.id,
        lang: results[0]?.lang ?? "en",
        profile: results[0]?.profile ?? "",
        totals: {
          files: files.length,
          passed: files.filter((f) => f.status === "pass").length,
          failed: files.filter((f) => f.status !== "pass").length,
          fixable: 0,
        },
        files,
        ...(jobs.length ? { jobs: runJobsOf(jobs) } : {}),
      });
      // What the client sees: each file's verdict and its rule ids, not the firm's usage or history.
      return {
        status: 201,
        body: {
          totals: { files: files.length, passed: files.filter((f) => f.status === "pass").length },
          files: files.map((f) => ({ file: f.file, status: f.status, blocking: f.blocking, rules: f.rules })),
        },
      };
    }

    const { account } = await authenticate(req);
    const ent = await billing.entitlement(account);
    const plan = ent.plan;

    if (method === "GET" && p === "/v1/account") {
      return {
        status: 200,
        body: {
          account,
          plan,
          usage: await store.getUsage(account.id, periodOf(now())),
          ...(plan.metered ? { meter: await billing.usageStatement(account, periodOf(now())) } : {}),
          subscription: ent.subscription,
          graceUntil: ent.graceUntil,
          billing: { available: billing.available, plans: billing.plans().filter((x) => x.purchasable) },
        },
      };
    }

    if (p === "/v1/account/email") {
      if (method === "POST") {
        requireEmail();
        const body = json(await readBody(req, 4096));
        const email = normalizeEmail(body.email);
        if (!email) throw new HttpError(400, "invalid", "email must be one email address.");
        if (account.email === email) return { status: 200, body: { email, verified: true } };
        const sent = await sendLink(account, "verify", email, body.lang);
        if (!sent) throw new HttpError(429, "rate_limited", "Too many links were sent to this address; try again later.");
        return { status: 202, body: { email, verified: false } };
      }
      if (method === "DELETE") {
        await store.setAccountEmail(account.id, null);
        return { status: 204, body: null };
      }
    }

    if (method === "PUT" && p === "/v1/account/digest") {
      const body = json(await readBody(req, 4096));
      const digest = digestFrequency(body.digest);
      if (!digest) throw new HttpError(400, "invalid", 'digest must be "off", "weekly" or "monthly".');
      const lang = digestLang(body.lang ?? account.digestLang);
      if (digest !== "off") {
        requireEmail();
        if (!account.email) throw new HttpError(409, "no_email", "Add and confirm a sign-in email first; the summary goes to that address.");
      }
      await store.setAccountDigest(account.id, digest, lang);
      return { status: 200, body: { digest, lang } };
    }

    if (method === "POST" && p === "/v1/billing/checkout") {
      return { status: 201, body: await billing.checkout(account, json(await readBody(req, 16 * 1024))) };
    }
    if (method === "POST" && p === "/v1/billing/portal") {
      return { status: 200, body: await billing.portal(account) };
    }
    if (method === "GET" && p === "/v1/billing/usage") {
      const period = url.searchParams.get("period") ?? periodOf(now());
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new HttpError(400, "invalid", "period must be YYYY-MM.");
      return { status: 200, body: { metered: Boolean(plan.metered), ...(await billing.usageStatement(account, period)) } };
    }

    if (p === "/v1/keys") {
      if (method === "GET") {
        const items = (await store.listApiKeys(account.id)).map(({ hash: _hash, ...rest }) => rest);
        return { status: 200, body: { items } };
      }
      if (method === "POST") {
        if ((await store.listApiKeys(account.id)).length >= plan.apiKeys)
          throw new HttpError(403, "limit", `Your plan allows ${plan.apiKeys} active API keys.`);
        const body = json(await readBody(req));
        const k = generateApiKey();
        const rec = await store.createApiKey(account.id, { name: text(body.name, 100) || "key", prefix: k.prefix, hash: k.hash });
        const { hash: _hash, ...rest } = rec;
        return { status: 201, body: { ...rest, apiKey: k.secret } };
      }
    }
    if (method === "DELETE" && (m = /^\/v1\/keys\/([\w-]+)$/.exec(p))) {
      if (!(await store.revokeApiKey(account.id, m[1]))) throw new HttpError(404, "not_found", "No such key.");
      return { status: 204, body: null };
    }

    if (method === "POST" && p === "/v1/check") {
      const bytes = await readBody(req);
      if (!bytes.length) throw new HttpError(400, "invalid", "Send one invoice as the request body.");
      if (bytes.length > MAX_FILE) throw new HttpError(413, "too_large", `An invoice may be at most ${MAX_FILE} bytes.`);
      const name = text(url.searchParams.get("name"), 200) || (/pdf/i.test(req.headers["content-type"] ?? "") ? "invoice.pdf" : "invoice.xml");
      const source = invoiceSource(name, bytes);
      const hash = sha256(source);
      const { value: result, charged } = await metered(account, plan, [hash], () =>
        checkInvoice({ name, source }, { ...checkOptionsFor(url), ...llmFor(account, plan)(hash), cache: boundedCache }),
      );
      await markErrors(account, [[hash, result]]);
      return { status: 200, body: result, headers: await usageHeaders(account, plan, charged) };
    }

    if (method === "POST" && p === "/v1/view") {
      // The readable view (pro/view.mjs): the invoice as a printable HTML page with each finding
      // on the field it is about. It runs the same check as POST /v1/check (no fixes), metered the
      // same way: one unit per file and month by SHA-256, so viewing a file already checked this
      // month is free. The page is text only, script-free and carries its own CSP.
      const bytes = await readBody(req);
      if (!bytes.length) throw new HttpError(400, "invalid", "Send one invoice as the request body.");
      if (bytes.length > MAX_FILE) throw new HttpError(413, "too_large", `An invoice may be at most ${MAX_FILE} bytes.`);
      const name = text(url.searchParams.get("name"), 200) || (/pdf/i.test(req.headers["content-type"] ?? "") ? "invoice.pdf" : "invoice.xml");
      const source = invoiceSource(name, bytes);
      const hash = sha256(source);
      const opts = { ...checkOptionsFor(url), fix: false };
      const { value: result, charged } = await metered(account, plan, [hash], () =>
        checkInvoice({ name, source }, { ...opts, ...llmFor(account, plan)(hash), cache: boundedCache }),
      );
      await markErrors(account, [[hash, result]]);
      let invoice = null;
      try {
        invoice = (await inspectInvoiceSource(name, source)).invoice ?? null;
      } catch {
        invoice = null;
      }
      const page = renderInvoiceView(invoice, result, { lang: opts.lang, now: now() });
      const base = name.replace(/\.[^.]*$/, "").replace(/[^\w.-]+/g, "_").slice(0, 80) || "invoice";
      return {
        status: 200,
        raw: Buffer.from(page, "utf8"),
        headers: {
          "content-type": "text/html; charset=utf-8",
          "content-security-policy": VIEW_CSP,
          "content-disposition": `attachment; filename="${base}-view.html"`,
          "referrer-policy": "no-referrer",
          "x-check-status": result.status,
          ...(await usageHeaders(account, plan, charged)),
        },
      };
    }

    if (method === "POST" && p === "/v1/convert") {
      // PDF to ZUGFeRD, part 1: a plain PDF invoice in, the creator's draft out with the line each
      // value was read from (pdf-draft.mjs). Deterministic, no model; not metered (nothing is checked
      // yet: the e-invoice made from the draft is metered when it is checked).
      const bytes = await readBody(req, MAX_PDF);
      if (!bytes.length) throw new HttpError(400, "invalid", "Send one PDF invoice as the request body.");
      if (bytes.length > MAX_PDF) throw new HttpError(413, "too_large", `A PDF may be at most ${MAX_PDF} bytes.`);
      const profileParam = url.searchParams.get("profile") ?? "en16931";
      if (!CONVERT_PROFILES.includes(profileParam)) throw new HttpError(400, "invalid", "profile is en16931, xrechnung, peppol or france.");
      const result = await draftFromPdf(new Uint8Array(bytes), { profile: profileParam });
      if (result.reason === "not_pdf") throw new HttpError(415, "not_pdf", "The body is not a PDF.");
      return { status: 200, body: { profile: profileParam, ...result } };
    }

    if (method === "POST" && p === "/v1/convert/build") {
      // PDF to ZUGFeRD, part 2: the draft the person confirmed and completed on the workspace's
      // convert screen, written as Factur-X / ZUGFeRD (PDF), CII or UBL XML by the same creator the
      // free generator uses, then checked like POST /v1/check. A draft the creator cannot build
      // answers 200 with ok: false and its errors, unmetered. A built file costs one unit, counted
      // by the SHA-256 of its XML (the Factur-X PDF carries its creation time, so the same invoice
      // rebuilt would otherwise count again).
      const body = json(await readBody(req, MAX_FILE));
      if (!body || typeof body !== "object" || !body.draft || typeof body.draft !== "object" || Array.isArray(body.draft))
        throw new HttpError(400, "invalid", 'Send {"draft": {...}, "format": "facturx" | "cii" | "ubl", "profile": "en16931" | "xrechnung" | "peppol" | "france"}.');
      const format = body.format ?? "facturx";
      if (!BUILD_FORMATS.includes(format)) throw new HttpError(400, "invalid", "format is facturx, cii or ubl.");
      const profileParam = body.profile ?? "en16931";
      // france (2026-11-30): the creator's France profile (SIREN, billing mode BT-23, the PMD/PMT/AAB
      // notes), checked with the BR-FR rules; the convert screen shows those fields (port-generate-creator).
      if (!CONVERT_PROFILES.includes(profileParam)) throw new HttpError(400, "invalid", "profile is en16931, xrechnung, peppol or france.");
      // Saving to a client's history (part 3): the client is looked up before anything is built or
      // metered, so a wrong id costs nothing; the run records what this server built and checked,
      // never a result the browser sends.
      let client = null;
      if (body.clientId !== undefined && body.clientId !== null && body.clientId !== "") {
        if (typeof body.clientId !== "string" || !/^[\w-]{1,100}$/.test(body.clientId)) throw new HttpError(400, "invalid", "clientId must be a client's id.");
        client = await store.getClient(account.id, body.clientId);
        if (!client) throw new HttpError(404, "not_found", "No such client.");
      }
      const made = buildEinvoice(body.draft, format, profileParam, now());
      if (!made.ok) return { status: 200, body: { ok: false, format, profile: profileParam, errors: made.errors, warnings: made.warnings } };
      const source = made.pdf ?? made.xml;
      const hash = sha256(made.xml);
      const opts = { ...checkOptions(url), profile: profileParam === "en16931" ? "auto" : profileParam, schematron: true, fix: false };
      const { value: check, charged } = await metered(account, plan, [hash], () =>
        checkInvoice({ name: made.filename, source }, { ...opts, ...llmFor(account, plan)(hash), cache: boundedCache }),
      );
      await markErrors(account, [[hash, check]]);
      const run = client ? await store.addRun(account.id, convertRunOf(client.id, check, { format, xmlSha256: hash })) : undefined;
      return {
        status: 200,
        body: {
          ok: true,
          format,
          profile: profileParam,
          filename: made.filename,
          contentType: made.pdf ? "application/pdf" : "application/xml",
          content: Buffer.from(made.pdf ?? made.xml).toString("base64"),
          totals: made.totals,
          warnings: made.warnings,
          check,
          ...(run ? { run } : {}),
        },
        headers: await usageHeaders(account, plan, charged),
      };
    }
    if (method === "GET" && p === "/v1/dashboard") {
      const days = dashboardDays(url.searchParams.get("days") ?? undefined);
      const at = now();
      const dash = await dashboardFor(store, account.id, days, at);
      if (url.searchParams.get("format") === "csv") {
        const lang = /** @type {"de" | "fr" | "en" | "nl" | "pl"} */ (["de", "fr", "nl", "pl"].includes(url.searchParams.get("lang") ?? "") ? url.searchParams.get("lang") : "en");
        return {
          status: 200,
          raw: Buffer.from(dashboardCsv(dash, lang), "utf8"),
          headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="clients-${at.toISOString().slice(0, 10)}.csv"` },
        };
      }
      return { status: 200, body: dash };
    }

    if (p === "/v1/clients/import" && method === "POST") {
      // A firm's client list in one go. Rows matching a client already there (by reference, else
      // by name) are skipped, or with `update: true` given the row's non-empty values (an empty
      // cell never blanks a field). New clients stop at the plan's limit; the rest are reported.
      const body = json(await readBody(req, MAX_CSV_BYTES * 2));
      if (typeof body.csv !== "string") throw new HttpError(400, "invalid", "csv must be the file's text.");
      const dryRun = url.searchParams.get("dryRun") === "1" || body.dryRun === true;
      const update = body.update === true;
      const parsed = parseClientCsv(body.csv);
      const fatal = parsed.errors.find((e) => e.line === 0 || e.code === "no_name_column");
      if (fatal) throw new HttpError(400, fatal.code, fatal.message);
      const existing = await store.listClients(account.id);
      let count = existing.length;
      /** @type {{ line: number, id: string | null, name: string }[]} */
      const created = [];
      /** @type {{ line: number, id: string, name: string, fields: string[] }[]} */
      const updated = [];
      /** @type {{ line: number, name: string, reason: "exists" | "duplicate" | "limit" | "unchanged" }[]} */
      const skipped = [];
      for (const { row, match, duplicate } of matchClients(parsed.rows, existing)) {
        if (duplicate) {
          skipped.push({ line: row.line, name: row.name, reason: "duplicate" });
          continue;
        }
        if (match) {
          if (!update) {
            skipped.push({ line: row.line, name: row.name, reason: "exists" });
            continue;
          }
          const old = existing.find((c) => c.id === match);
          /** @type {Record<string, string>} */
          const patch = {};
          for (const f of /** @type {const} */ (["country", "vatId", "reference", "size"])) if (row[f] && row[f] !== (old?.[f] ?? "")) patch[f] = row[f];
          if (!Object.keys(patch).length) {
            skipped.push({ line: row.line, name: row.name, reason: "unchanged" });
            continue;
          }
          if (!dryRun) await store.updateClient(account.id, match, { ...patch, ...(patch.size !== undefined ? { size: sizeOf(patch.size) } : {}) });
          updated.push({ line: row.line, id: match, name: row.name, fields: Object.keys(patch) });
          continue;
        }
        if (count >= plan.clients) {
          skipped.push({ line: row.line, name: row.name, reason: "limit" });
          continue;
        }
        count++;
        const fields = { name: row.name, country: row.country, vatId: row.vatId, reference: row.reference, size: sizeOf(row.size) };
        const client = dryRun ? null : await store.createClient(account.id, fields);
        created.push({ line: row.line, id: client?.id ?? null, name: row.name });
      }
      return {
        status: dryRun ? 200 : 201,
        body: { dryRun, created, updated, skipped, errors: parsed.errors, columns: parsed.columns, limit: plan.clients },
      };
    }

    if (p === "/v1/clients") {
      if (method === "GET") return { status: 200, body: { items: await store.listClients(account.id) } };
      if (method === "POST") {
        if ((await store.countClients(account.id)) >= plan.clients)
          throw new HttpError(403, "limit", `Your plan allows ${plan.clients} clients.`);
        const body = json(await readBody(req));
        const name = text(body.name, 200);
        if (!name) throw new HttpError(400, "invalid", "name is required.");
        const client = await store.createClient(account.id, {
          name,
          country: text(body.country, 2).toUpperCase(),
          vatId: text(body.vatId, 30),
          reference: text(body.reference, 100),
          size: sizeOf(body.size),
        });
        return { status: 201, body: client };
      }
    }

    if ((m = /^\/v1\/clients\/([\w-]+)(\/.*)?$/.exec(p))) {
      const client = await store.getClient(account.id, m[1]);
      if (!client) throw new HttpError(404, "not_found", "No such client.");
      const rest = m[2] ?? "";
      if (rest === "" && method === "GET") return { status: 200, body: client };
      if (rest === "" && method === "DELETE") {
        await store.deleteClient(account.id, client.id);
        return { status: 204, body: null };
      }
      if (rest === "" && method === "PATCH") {
        const body = json(await readBody(req));
        /** @type {{ name?: string, country?: string, vatId?: string, reference?: string, size?: string }} */
        const patch = {};
        if (body.name !== undefined) {
          patch.name = text(body.name, 200);
          if (!patch.name) throw new HttpError(400, "invalid", "name cannot be empty.");
        }
        if (body.country !== undefined) patch.country = text(body.country, 2).toUpperCase();
        if (body.vatId !== undefined) patch.vatId = text(body.vatId, 30);
        if (body.reference !== undefined) patch.reference = text(body.reference, 100);
        if (body.size !== undefined) patch.size = sizeOf(body.size);
        const updated = await store.updateClient(account.id, client.id, patch);
        if (!updated) throw new HttpError(404, "not_found", "No such client.");
        return { status: 200, body: updated };
      }
      if (rest === "/upload-link") {
        if (method === "GET") return { status: 200, body: { link: await store.getUploadLink(account.id, client.id) } };
        if (method === "DELETE") {
          await store.deleteUploadLink(account.id, client.id);
          return { status: 204, body: null };
        }
        if (method === "POST") {
          const raw = await readBody(req, 4096);
          const body = raw.length ? json(raw) : {};
          const days = body.days === undefined ? UPLOAD_DAYS_DEFAULT : Number(body.days);
          if (!Number.isInteger(days) || days < 1 || days > UPLOAD_DAYS_MAX) throw new HttpError(400, "invalid", `days must be a whole number from 1 to ${UPLOAD_DAYS_MAX}.`);
          // Emailing the link: every check runs before the link is made, so a refused send leaves the
          // old link working.
          const sendTo = body.email === undefined || body.email === null || body.email === "" ? null : normalizeEmail(body.email);
          if (sendTo === null && !(body.email === undefined || body.email === null || body.email === "")) throw new HttpError(400, "invalid", "email must be one email address.");
          if (sendTo) {
            if (!uploadEmailOn) throw new HttpError(503, "email_unavailable", "This server does not email upload links; copy the link and send it yourself.");
            if (!account.email) throw new HttpError(409, "no_email", "Add and confirm a sign-in email first; the message names it as the address your client can write to.");
            if (!uploadEmails.take(account.id)) throw new HttpError(429, "rate_limited", "Too many upload links emailed today; copy the link and send it yourself.");
          }
          const tok = generateLinkToken();
          const link = await store.setUploadLink(account.id, client.id, { hash: tok.hash, expiresAt: new Date(now().getTime() + days * 86_400_000).toISOString() });
          if (!link) throw new HttpError(404, "not_found", "No such client.");
          // The secret rides in the fragment, which browsers never send to a server or a Referer.
          const path = `/app/upload#t=${tok.secret}`;
          const url = appUrl ? `${appUrl}${path}` : null;
          if (!sendTo) return { status: 201, body: { link, token: tok.secret, path, url } };
          const msg = uploadLinkMessage(body.lang, { firm: account.name, client: client.name, link: `${appUrl}${path}`, until: link.expiresAt.slice(0, 10), contact: account.email });
          let emailed = true;
          try {
            await /** @type {import("./email.mjs").Mailer} */ (mailer).send({ to: sendTo, ...msg });
          } catch (e) {
            // The link exists either way; the card shows it to copy.
            emailed = false;
            console.error("einvoice-pro: upload link email failed", e instanceof Error ? e.message.slice(0, 200) : "unknown");
          }
          return { status: 201, body: { link, token: tok.secret, path, url, emailed, emailedTo: sendTo } };
        }
      }
      if (rest === "/history" && method === "GET") {
        const limit = Number(url.searchParams.get("limit") ?? "20") || 20;
        const before = url.searchParams.get("before") ?? undefined;
        return { status: 200, body: await store.listRuns(account.id, client.id, { limit, before }) };
      }
      let r;
      if ((r = /^\/runs\/([\w-]+)$/.exec(rest)) && method === "GET") {
        const run = await store.getRun(account.id, client.id, r[1]);
        if (!run) throw new HttpError(404, "not_found", "No such run.");
        return { status: 200, body: run };
      }
      if (rest === "/batches" && method === "POST") {
        const body = json(await readBody(req));
        const docs = Array.isArray(body.documents) ? body.documents : null;
        if (!docs || !docs.length) throw new HttpError(400, "invalid", "documents must be a non-empty list.");
        if (docs.length > MAX_BATCH) throw new HttpError(400, "invalid", `A batch holds at most ${MAX_BATCH} documents.`);
        const inputs = docs.map((/** @type {any} */ d, /** @type {number} */ i) => {
          const name = text(d?.name, 200) || `invoice-${i + 1}.xml`;
          if (typeof d?.content !== "string") throw new HttpError(400, "invalid", `documents[${i}].content must be a string.`);
          const bytes = d.encoding === "base64" ? Buffer.from(d.content, "base64") : Buffer.from(d.content, "utf8");
          if (bytes.length > MAX_FILE) throw new HttpError(413, "too_large", `${name} exceeds ${MAX_FILE} bytes.`);
          return { name, source: invoiceSource(name, bytes) };
        });
        const opts = { ...checkOptionsFor(url), cache: boundedCache };
        const llmForInvoice = llmFor(account, plan);
        const hashes = inputs.map((input) => sha256(input.source));
        const { value: results, charged } = await metered(account, plan, hashes, async () => {
          const out = [];
          for (const [i, input] of inputs.entries()) out.push(await checkInvoice(input, { ...opts, ...llmForInvoice(hashes[i]) }));
          return out;
        });
        await markErrors(account, results.map((r, i) => [hashes[i], r]));
        const files = results.map(runFileOf);
        // Final invoices against the progress invoices in the same batch (pro/progress.mjs): a
        // cross-file reading, not metered, never changing a file's status. Only when one is there.
        // The history keeps file names, statuses and rule ids of each job (RunJob), as for files.
        const jobs = await jobsOf(inputs, results[0]?.lang);
        const run = await store.addRun(account.id, {
          clientId: client.id,
          lang: results[0]?.lang ?? "en",
          profile: results[0]?.profile ?? "",
          totals: {
            files: files.length,
            passed: files.filter((f) => f.status === "pass").length,
            failed: files.filter((f) => f.status !== "pass").length,
            fixable: files.filter((f) => f.fixesApplied.length).length,
          },
          files,
          ...(jobs.length ? { jobs: runJobsOf(jobs) } : {}),
        });
        return { status: 201, body: { run, results, ...(jobs.length ? { jobs } : {}) }, headers: await usageHeaders(account, plan, charged) };
      }
    }

    throw new HttpError(404, "not_found", "No such route.");
  }

  /** @param {import("node:http").IncomingMessage} req @param {import("node:http").ServerResponse} res */
  return async function handle(req, res) {
    const url = new URL(req.url ?? "/", "http://localhost");
    /** @type {{ status: number, body?: unknown, raw?: Buffer, headers?: Record<string, string> }} */
    let out;
    try {
      out = await route(req, url);
    } catch (e) {
      if (e instanceof HttpError || e instanceof BillingError || e instanceof AdminError) out = { status: e.status, body: { error: { code: e.code, message: e.message } } };
      else {
        // Cut short, as the other logs are: a parser's message can quote the invoice it read.
        console.error("einvoice-pro: internal error", e instanceof Error ? e.message.slice(0, 200) : "unknown");
        out = { status: 500, body: { error: { code: "internal", message: "Internal error." } } };
      }
    }
    res.writeHead(out.status, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...(out.headers ?? {}),
    });
    res.end(out.raw ?? (out.body === null || out.body === undefined ? "" : JSON.stringify(out.body)));
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const env = process.env;
  const kind = env.PRO_DB_FILE ? "sqlite" : env.PRO_DATA_FILE ? "file" : "memory";
  const store = env.PRO_DB_FILE
    ? await openSqliteStore(env.PRO_DB_FILE)
    : env.PRO_DATA_FILE
      ? new FileStore(env.PRO_DATA_FILE)
      : new MemoryStore();
  const llm = await loadLlmFromEnv(env);
  const port = Number(env.PORT) || 8790;
  const now = () => new Date();
  const billing = createBilling({ env, store, now });
  const mailer = mailerFromEnv(env);
  createServer(createProHandler({ store, llm, env, now, billing, mailer })).listen(port, () => {
    const paid = billing.available ? `on (${billing.providerName})` : "dark";
    const email = mailer && env.APP_URL ? `on (${mailer.name})` : "off";
    console.log(`einvoice-preflight pro API on :${port} (store: ${kind}, explanations: ${llm ? "templates + model" : "templates only"}, paid plans: ${paid}, email sign-in: ${email})`);
  });
}
