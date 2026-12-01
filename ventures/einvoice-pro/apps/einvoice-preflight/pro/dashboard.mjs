// @ts-check
// The accountant's view across every client: which companies sent invoices that still fail, which
// rules fail most, and who has not been checked lately. Built only from the stored run history
// (file names, hashes, statuses and rule ids: invoice contents are never stored), so it costs no
// metering and no model call. Proprietary (see ../LICENSE, part 2).

/** @typedef {import("./store.mjs").Client} Client */
/** @typedef {import("./store.mjs").Run} Run */
/** @typedef {import("./store.mjs").RunFile} RunFile */
import { daysUntil, mandateFor, needsSize, SOON_DAYS } from "./mandate.mjs";

/**
 * - `attention`: at least one invoice checked in the window still fails (no passing fix, and no
 *   passing re-check of the same file or of its fixed copy since), or a final invoice's deduction
 *   needs checking (its latest job in the window is `check`, pro/progress.mjs; added 2026-11-30).
 * - `ok`: checked in the window, nothing open.
 * - `idle`: checked before, but not in the window.
 * - `never`: no check yet.
 * @typedef {"attention" | "ok" | "idle" | "never"} ClientStatus
 *
 * @typedef {{ rule: string, files: number }} RuleCount
 * @typedef {{ file: string, sha256: string, checkedAt: string, rules: string[], blocking: number }} OpenFile
 * @typedef {{ file: string, checkedAt: string, rules: string[], settles: string[] }} OpenJob
 * @typedef {{ id: string, name: string, country: string, vatId: string, reference: string,
 *   status: ClientStatus, lastCheckedAt: string | null, runs: number, files: number, passed: number,
 *   failed: number, fixedToPass: number, open: number, passRate: number | null, topRules: RuleCount[],
 *   openFiles: OpenFile[], jobs: number, jobsToCheck: number, openJobs: OpenJob[],
 *   size: string, mandate: import("./mandate.mjs").Mandate | null, mandateInDays: number | null, sizeMissing: boolean }} ClientSummary
 *   `mandate`: when the client must start issuing structured e-invoices (pro/mandate.mjs, added
 *   2026-12-01), null when its country is not covered or its size class is not set (`sizeMissing`).
 * @typedef {{ days: number, since: string, generatedAt: string,
 *   totals: { clients: number, attention: number, ok: number, idle: number, never: number, runs: number,
 *     files: number, passed: number, failed: number, fixedToPass: number, open: number, passRate: number | null,
 *     jobs: number, jobsToCheck: number, issuing: number, issuingSoon: number, sizeMissing: number,
 *     nextIssuingDate: string | null },
 *   topRules: RuleCount[], clients: ClientSummary[] }} Dashboard
 */

export const DEFAULT_DAYS = 30;
export const MAX_DAYS = 366;
/** Rules and open files listed per client; the totals count all of them. */
export const TOP_RULES = 5;
export const OPEN_FILES = 20;

/** @param {unknown} v */
export function dashboardDays(v) {
  const n = Math.floor(Number(v ?? DEFAULT_DAYS));
  if (!Number.isFinite(n) || n < 1) return DEFAULT_DAYS;
  return Math.min(n, MAX_DAYS);
}

const ORDER = /** @type {Record<ClientStatus, number>} */ ({ attention: 0, idle: 1, never: 2, ok: 3 });

/** @param {Map<string, number>} counts @param {number} [limit] @returns {RuleCount[]} */
function topOf(counts, limit = TOP_RULES) {
  return [...counts]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, limit)
    .map(([rule, files]) => ({ rule, files }));
}

/** @param {number} passed @param {number} files */
const rate = (passed, files) => (files ? Math.round((passed / files) * 1000) / 1000 : null);

/**
 * One client's summary. A file counts once per distinct content (SHA-256), at its latest check in
 * the window, so re-checking the same invoice does not inflate the numbers.
 * @param {Client} client
 * @param {Run[]} runs every run of this client in the window, any order
 * @param {string | null} lastEver the newest run's time, in or out of the window
 * @param {Date} [now] for the days until the client's issuing start
 * @returns {ClientSummary}
 */
export function summarizeClient(client, runs, lastEver, now = new Date()) {
  const sorted = [...runs].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  /** @type {Map<string, { f: RunFile, at: string }>} */
  const latest = new Map();
  /** Hashes that passed at some check in the window, oldest first: a later pass closes an earlier failure. */
  /** @type {Map<string, string>} */
  const passedAt = new Map();
  for (const run of sorted) {
    for (const f of run.files ?? []) {
      latest.set(f.sha256, { f, at: run.createdAt });
      if (f.status === "pass") passedAt.set(f.sha256, run.createdAt);
      if (f.fixedSha256 && f.fixedStatus === "pass") passedAt.set(f.fixedSha256, run.createdAt);
    }
  }
  let passed = 0;
  let failed = 0;
  let fixedToPass = 0;
  /** @type {Map<string, number>} */
  const rules = new Map();
  /** @type {OpenFile[]} */
  const open = [];
  for (const [sha, { f, at }] of latest) {
    if (f.status === "pass") {
      passed++;
      continue;
    }
    failed++;
    for (const r of new Set(f.rules ?? [])) rules.set(r, (rules.get(r) ?? 0) + 1);
    const fixed = f.fixedStatus === "pass";
    if (fixed) fixedToPass++;
    // Closed by a fix that passed, or by its fixed copy (or the same bytes) passing a later check.
    const closed = fixed || (f.fixedSha256 && passedAt.has(f.fixedSha256) && /** @type {string} */ (passedAt.get(f.fixedSha256)) >= at);
    if (!closed) open.push({ file: f.file, sha256: sha, checkedAt: at, rules: [...new Set(f.rules ?? [])], blocking: f.blocking ?? 0 });
  }
  open.sort((a, b) => (a.checkedAt < b.checkedAt ? 1 : a.checkedAt > b.checkedAt ? -1 : 0));
  const files = latest.size;
  // Jobs, by the final invoice's file name: its latest reading in the window counts, so checking
  // the corrected final invoice again (under the same name) with its progress invoices closes it.
  /** @type {Map<string, { j: import("./progress.mjs").RunJob, at: string }>} */
  const jobs = new Map();
  for (const run of sorted) for (const j of run.jobs ?? []) jobs.set(j.file, { j, at: run.createdAt });
  /** @type {OpenJob[]} */
  const openJobs = [];
  for (const { j, at } of jobs.values()) if (j.status === "check") openJobs.push({ file: j.file, checkedAt: at, rules: j.rules ?? [], settles: j.settles ?? [] });
  openJobs.sort((a, b) => (a.checkedAt < b.checkedAt ? 1 : a.checkedAt > b.checkedAt ? -1 : 0));
  /** @type {ClientStatus} */
  const status = !lastEver ? "never" : !runs.length ? "idle" : open.length || openJobs.length ? "attention" : "ok";
  const mandate = mandateFor(client.country ?? "", client.size);
  return {
    id: client.id,
    name: client.name,
    country: client.country ?? "",
    vatId: client.vatId ?? "",
    reference: client.reference ?? "",
    status,
    lastCheckedAt: lastEver,
    runs: runs.length,
    files,
    passed,
    failed,
    fixedToPass,
    open: open.length,
    passRate: rate(passed + fixedToPass, files),
    topRules: topOf(rules),
    openFiles: open.slice(0, OPEN_FILES),
    jobs: jobs.size,
    jobsToCheck: openJobs.length,
    openJobs: openJobs.slice(0, OPEN_FILES),
    size: client.size ?? "",
    mandate,
    mandateInDays: mandate ? daysUntil(mandate.date, now) : null,
    sizeMissing: !mandate && needsSize(client.country ?? ""),
  };
}

/**
 * @param {{ clients: Client[], runsByClient: Map<string, Run[]>, lastByClient: Map<string, string | null>,
 *   now: Date, days: number }} input
 * @returns {Dashboard}
 */
export function buildDashboard({ clients, runsByClient, lastByClient, now, days }) {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const summaries = clients.map((c) => summarizeClient(c, runsByClient.get(c.id) ?? [], lastByClient.get(c.id) ?? null, now));
  summaries.sort(
    (a, b) =>
      ORDER[a.status] - ORDER[b.status] ||
      b.open + b.jobsToCheck - (a.open + a.jobsToCheck) ||
      // longest unchecked first among the idle ones
      (a.lastCheckedAt ?? "").localeCompare(b.lastCheckedAt ?? "") * (a.status === "idle" ? 1 : 0) ||
      a.name.localeCompare(b.name),
  );
  // The per-client rule lists are truncated, so the firm-wide ranking counts again from the runs.
  /** @type {Map<string, number>} */
  const rules = new Map();
  for (const c of clients) {
    /** @type {Map<string, RunFile>} */
    const latest = new Map();
    const runs = [...(runsByClient.get(c.id) ?? [])].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    for (const run of runs) for (const f of run.files ?? []) latest.set(f.sha256, f);
    for (const f of latest.values()) if (f.status !== "pass") for (const r of new Set(f.rules ?? [])) rules.set(r, (rules.get(r) ?? 0) + 1);
  }
  const sum = (/** @type {(s: ClientSummary) => number} */ k) => summaries.reduce((n, s) => n + k(s), 0);
  const count = (/** @type {ClientStatus} */ st) => summaries.filter((s) => s.status === st).length;
  const files = sum((s) => s.files);
  const passed = sum((s) => s.passed);
  const fixedToPass = sum((s) => s.fixedToPass);
  const upcoming = summaries.filter((s) => s.mandateInDays !== null && s.mandateInDays > 0 && s.mandateInDays <= SOON_DAYS);
  return {
    days,
    since,
    generatedAt: now.toISOString(),
    totals: {
      clients: summaries.length,
      attention: count("attention"),
      ok: count("ok"),
      idle: count("idle"),
      never: count("never"),
      runs: sum((s) => s.runs),
      files,
      passed,
      failed: sum((s) => s.failed),
      fixedToPass,
      open: sum((s) => s.open),
      passRate: rate(passed + fixedToPass, files),
      jobs: sum((s) => s.jobs),
      jobsToCheck: sum((s) => s.jobsToCheck),
      // the issuing duty: already started, starting within SOON_DAYS, or unknown for want of a size class
      issuing: summaries.filter((s) => s.mandateInDays !== null && s.mandateInDays <= 0).length,
      issuingSoon: upcoming.length,
      sizeMissing: summaries.filter((s) => s.sizeMissing).length,
      nextIssuingDate: upcoming.map((s) => /** @type {import("./mandate.mjs").Mandate} */ (s.mandate).date).sort()[0] ?? null,
    },
    topRules: topOf(rules, 10),
    clients: summaries,
  };
}

/**
 * Every run of one client since `since`, by paging the store's history (newest first, 100 a page),
 * so all four stores serve it without a new query. Returns the newest run's time as well.
 * @param {{ listRuns: (a: string, c: string, o: { limit?: number, before?: string }) => Promise<{ items: Run[], nextCursor: string | null }> }} store
 * @param {string} accountId @param {string} clientId @param {string} since
 * @param {number} [maxPages] a bound on the work one request does
 */
export async function runsSince(store, accountId, clientId, since, maxPages = 50) {
  /** @type {Run[]} */
  const out = [];
  /** @type {string | null} */
  let last = null;
  /** @type {string | undefined} */
  let before;
  for (let page = 0; page < maxPages; page++) {
    const { items, nextCursor } = await store.listRuns(accountId, clientId, { limit: 100, before });
    if (page === 0) last = items[0]?.createdAt ?? null;
    let older = false;
    for (const r of items) {
      if (r.createdAt >= since) out.push(r);
      else older = true;
    }
    if (older || !nextCursor) break;
    before = nextCursor;
  }
  return { runs: out, last };
}

/** A spreadsheet cell: quoted, and a leading = + - @ (or tab/CR) neutralised so it is not run as a formula. @param {unknown} v */
export function csvCell(v) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n;']/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const CSV_HEAD = {
  en: ["Client", "Country", "VAT ID", "Reference", "Status", "Last checked", "Checks", "Invoices", "Passed", "Failed", "Fixed to pass", "Still failing", "Pass rate %", "Top rules", "Final invoices to check", "Issuing e-invoices from (date)"],
  de: ["Mandant", "Land", "USt-IdNr.", "Referenz", "Status", "Zuletzt geprüft", "Prüfläufe", "Rechnungen", "Bestanden", "Fehlerhaft", "Durch Korrektur bestanden", "Noch fehlerhaft", "Quote bestanden %", "Häufigste Regeln", "Schlussrechnungen zu prüfen", "E-Rechnungen ausstellen ab"],
  fr: ["Client", "Pays", "N° TVA", "Référence", "Statut", "Dernier contrôle", "Contrôles", "Factures", "Conformes", "Non conformes", "Conformes après correction", "Encore non conformes", "Taux de conformité %", "Règles les plus fréquentes", "Factures finales à vérifier", "Émission de factures électroniques à partir du"],
  nl: ["Klant", "Land", "Btw-nummer", "Referentie", "Status", "Laatst gecontroleerd", "Controles", "Facturen", "Goedgekeurd", "Afgekeurd", "Goedgekeurd na correctie", "Nog afgekeurd", "Percentage goedgekeurd %", "Meest voorkomende regels", "Eindfacturen te controleren", "E-facturen uitreiken vanaf"],
  pl: ["Klient", "Kraj", "NIP / nr VAT", "Numer referencyjny", "Status", "Ostatnie sprawdzenie", "Sprawdzenia", "Faktury", "Poprawne", "Błędne", "Poprawne po korekcie", "Nadal błędne", "Odsetek poprawnych %", "Najczęstsze reguły", "Faktury końcowe do sprawdzenia", "Obowiązek wystawiania e-faktur od"],
};
const CSV_STATUS = {
  en: { attention: "needs attention", ok: "ok", idle: "not checked lately", never: "never checked" },
  de: { attention: "Handlungsbedarf", ok: "in Ordnung", idle: "länger nicht geprüft", never: "noch nie geprüft" },
  fr: { attention: "à traiter", ok: "conforme", idle: "pas contrôlé récemment", never: "jamais contrôlé" },
  nl: { attention: "actie nodig", ok: "in orde", idle: "lang niet gecontroleerd", never: "nooit gecontroleerd" },
  pl: { attention: "wymaga uwagi", ok: "w porządku", idle: "dawno nie sprawdzano", never: "nigdy nie sprawdzano" },
};

/** The CSV's issuing-start cell when the country's date depends on a size class nobody set. */
const SIZE_MISSING = /** @type {Record<string, string>} */ ({
  en: "set the size class",
  de: "Größenklasse angeben",
  fr: "indiquer la catégorie de taille",
  nl: "grootteklasse invullen",
  pl: "podaj klasę wielkości",
});

/** One row per client, UTF-8 with a BOM so Excel opens umlauts and accents correctly. @param {Dashboard} d @param {"de" | "fr" | "en" | "nl" | "pl"} lang */
export function dashboardCsv(d, lang) {
  const head = CSV_HEAD[lang] ?? CSV_HEAD.en;
  const st = CSV_STATUS[lang] ?? CSV_STATUS.en;
  const rows = d.clients.map((c) => [
    c.name,
    c.country,
    c.vatId,
    c.reference,
    st[c.status],
    c.lastCheckedAt ? c.lastCheckedAt.slice(0, 10) : "",
    c.runs,
    c.files,
    c.passed,
    c.failed,
    c.fixedToPass,
    c.open,
    c.passRate === null ? "" : Math.round(c.passRate * 1000) / 10,
    c.topRules.map((r) => `${r.rule} (${r.files})`).join(", "),
    c.jobsToCheck,
    c.mandate ? c.mandate.date : c.sizeMissing ? SIZE_MISSING[lang] ?? SIZE_MISSING.en : "",
  ]);
  return `\uFEFF${[head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/**
 * The dashboard of one account over `days`, read from the store (the /v1/dashboard route and the
 * summary email share it, pro/digest.mjs).
 * @param {any} store @param {string} accountId @param {number} days @param {Date} at @returns {Promise<Dashboard>}
 */
export async function dashboardFor(store, accountId, days, at) {
  const since = new Date(at.getTime() - days * 86_400_000).toISOString();
  /** @type {Client[]} */
  const clients = await store.listClients(accountId);
  const runsByClient = new Map();
  const lastByClient = new Map();
  for (const c of clients) {
    const { runs, last } = await runsSince(store, accountId, c.id, since);
    runsByClient.set(c.id, runs);
    lastByClient.set(c.id, last);
  }
  return buildDashboard({ clients, runsByClient, lastByClient, now: at, days });
}
