// @ts-check
// Final invoice against its progress invoices (added 2026-11-29, final-invoice-deductions).
// Proprietary (see ../LICENSE, part 2).
//
// Why: a construction job is billed as progress invoices (Abschlagsrechnung, type code 875, or a
// partial invoice, 326) and settled by a final invoice (Schlussrechnung, 877; a partial final
// invoice, Teilschlussrechnung, is 876). The final invoice must deduct what the progress invoices
// already billed. abschlagsrechnung-bench.mjs measured that a final invoice which deducts nothing,
// or deducts the progress invoices' net instead of their gross, passes every official rule
// (EN 16931, KoSIT, Peppol): each file is valid on its own. Only reading the job's invoices
// together shows it, and that is what this module does, on the files of one batch.
//
// It is a cross-file reading, not a validity verdict: every finding is a warning or information,
// never blocking, and the file's own status stays the checker's. Deterministic arithmetic on the
// parsed totals only (BT-109 net, BT-112 gross, BT-113 paid in advance, BT-115 amount due, line
// net amounts BT-131); no model. Amounts are compared in cents.
//
//   PRO-JOB-001  warning      the final invoice deducts nothing (BT-113 empty and no minus lines)
//   PRO-JOB-002  warning      it deducts the progress invoices' net amounts, not their gross
//   PRO-JOB-003  warning      it deducts another amount (figures and difference given)
//   PRO-JOB-004  information  it names a progress invoice (BT-25) that is not in this batch
//   PRO-JOB-005  warning      a progress invoice in the batch (same seller, buyer and currency,
//                             issued on or before it) is not named in its BT-25
//   PRO-JOB-006  information  the deduction matches (as paid in advance, or as minus lines)
//
// Which progress invoices a final invoice settles: the batch's files it names in BT-25 (all of
// them: ubl.mjs and cii.mjs keep every reference as preceding_invoices); if it names none, the
// batch's 875 and 326 invoices from the same seller to the same buyer in the same currency, issued
// on or before it. The expected deduction is the sum of their amounts due (BT-115): for a progress
// invoice that deducts nothing itself that is its gross, and for one billed cumulatively (each
// deducting the earlier ones) it is what was actually asked for, so the sum is right both ways.

/** @typedef {"de" | "fr" | "en" | "nl" | "pl"} Lang */
/** @typedef {{ rule: string, severity: "warning" | "information", message: string }} JobFinding */
/**
 * What the run history keeps of a job (added 2026-11-30): file names, a status and rule ids, the
 * same kinds of data it keeps for each file (DPA Annex I, "In the check history"). No invoice
 * numbers, amounts or message texts: a BT-25 the batch did not contain is only counted.
 * @typedef {{ file: string, status: "ok" | "check" | "incomplete", rules: string[], settles: string[], missing: number }} RunJob
 */
/** @typedef {{ file: string, number: string, code: string, net: number | null, gross: number | null, due: number | null }} JobInvoice */
/**
 * @typedef {{ final: JobInvoice & { prepaid: number, minusLines: number },
 *   settles: JobInvoice[], missing: string[], expected: number | null, expectedNet: number | null,
 *   deducted: number, status: "ok" | "check" | "incomplete", findings: JobFinding[] }} Job
 */

export const SETTLING = new Set(["876", "877"]);
export const PROGRESS = new Set(["875", "326"]);

/** An amount in cents, or null. Accepts the parser's numbers and decimal strings. @param {unknown} v */
export function cents(v) {
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/** The parties and currency that make two invoices the same job. @param {any} inv */
function partyKey(inv) {
  const side = (/** @type {any} */ p) => String(p?.vat_id || p?.id || p?.name || "").replace(/\s+/g, "").toUpperCase();
  return `${side(inv?.supplier)}|${side(inv?.customer)}|${String(inv?.currency ?? "").toUpperCase()}`;
}

/** Every BT-25 the invoice names. @param {any} inv @returns {string[]} */
function references(inv) {
  if (Array.isArray(inv?.preceding_invoices) && inv.preceding_invoices.length) return inv.preceding_invoices.map(String);
  return inv?.original_invoice ? [String(inv.original_invoice)] : [];
}

/** @param {string} file @param {any} inv @returns {JobInvoice} */
function summary(file, inv) {
  return {
    file,
    number: String(inv?.invoice_number ?? ""),
    code: String(inv?.document_code ?? ""),
    net: cents(inv?.totals?.net),
    gross: cents(inv?.totals?.gross),
    due: cents(inv?.totals?.due ?? inv?.totals?.payable),
  };
}

const LOCALE = { de: "de-DE", fr: "fr-FR", en: "en-GB", nl: "nl-NL", pl: "pl-PL" };

/** @param {number} c @param {string} currency @param {Lang} lang */
function money(c, currency, lang) {
  const n = new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(c / 100);
  return currency ? `${n} ${currency}` : n;
}

/**
 * The messages, by rule. Every text is the agent's. Dutch and Polish added 2026-11-30
 * (final-invoice-jobs-nl-pl-history): "voorschotfactuur" / "eindfactuur" read in Belgium and the
 * Netherlands alike, "faktura zaliczkowa" / "faktura końcowa" as in FA(3)'s ZAL and ROZ; the Polish
 * sentences put the invoice list in parentheses so it stays in the nominative. Neither has had the
 * native read the workspace's other Dutch and Polish strings await (ROADMAP Next 5, 7).
 * @type {Record<string, Record<Lang, (a: Record<string, string>) => string>>}
 */
const TEXT = {
  "PRO-JOB-001": {
    en: (a) => `Final invoice ${a.final} deducts nothing: no amount paid in advance (BT-113) and no minus lines, although ${a.list} in this batch billed ${a.expected}. As written, the whole job is due again. Enter the progress invoices' amounts as paid in advance (BT-113), or deduct them as minus lines with their VAT.`,
    de: (a) => `Die Schlussrechnung ${a.final} zieht nichts ab: kein bereits gezahlter Betrag (BT-113) und keine Minuspositionen, obwohl ${a.list} in diesem Stapel ${a.expected} berechnet haben. So ist der ganze Auftrag noch einmal fällig. Die Abschläge als bereits gezahlt (BT-113) eintragen oder als Minuspositionen mit Umsatzsteuer abziehen.`,
    fr: (a) => `La facture finale ${a.final} ne déduit rien : aucun montant payé d'avance (BT-113) ni ligne négative, alors que ${a.list} dans ce lot ont facturé ${a.expected}. Telle quelle, la totalité du marché est de nouveau exigible. Indiquer les acomptes comme montant payé d'avance (BT-113), ou les déduire en lignes négatives avec leur TVA.`,
    nl: (a) => `Eindfactuur ${a.final} trekt niets af: geen vooruitbetaald bedrag (BT-113) en geen minregels, hoewel in deze batch voor ${a.list} ${a.expected} werd gefactureerd. Zo is het hele werk opnieuw verschuldigd. Vermeld de bedragen van de voorschotfacturen als vooruitbetaald bedrag (BT-113), of trek ze af als minregels met hun btw.`,
    pl: (a) => `Faktura końcowa ${a.final} niczego nie odlicza: brak kwoty zapłaconej z góry (BT-113) i pozycji ujemnych, choć w tej partii zafakturowano już ${a.expected} (${a.list}). W tej postaci całe zlecenie jest należne ponownie. Wpisz kwoty faktur zaliczkowych jako kwotę zapłaconą z góry (BT-113) albo odlicz je jako pozycje ujemne z VAT.`,
  },
  "PRO-JOB-002": {
    en: (a) => `Final invoice ${a.final} deducts ${a.deducted}, the net amount of ${a.list}. Their gross amount, VAT included, is ${a.expected}, so ${a.diff} too much is still asked for. Deduct the gross amounts (BT-112) of the progress invoices.`,
    de: (a) => `Die Schlussrechnung ${a.final} zieht ${a.deducted} ab, den Nettobetrag von ${a.list}. Brutto, mit Umsatzsteuer, sind es ${a.expected}; es werden also ${a.diff} zu viel verlangt. Die Bruttobeträge (BT-112) der Abschlagsrechnungen abziehen.`,
    fr: (a) => `La facture finale ${a.final} déduit ${a.deducted}, le montant hors TVA de ${a.list}. Leur montant TTC est de ${a.expected} : ${a.diff} sont donc demandés en trop. Déduire les montants TTC (BT-112) des factures d'acompte.`,
    nl: (a) => `Eindfactuur ${a.final} trekt ${a.deducted} af, het nettobedrag van ${a.list}. Bruto, inclusief btw, is dat ${a.expected}; er wordt dus ${a.diff} te veel gevraagd. Trek de brutobedragen (BT-112) van de voorschotfacturen af.`,
    pl: (a) => `Faktura końcowa ${a.final} odlicza ${a.deducted}, czyli kwotę netto (${a.list}). Kwota brutto, z VAT, wynosi ${a.expected}, więc żąda się o ${a.diff} za dużo. Odlicz kwoty brutto (BT-112) faktur zaliczkowych.`,
  },
  "PRO-JOB-003": {
    en: (a) => `Final invoice ${a.final} deducts ${a.deducted}; ${a.list} in this batch asked for ${a.expected} (difference ${a.diff}). If a progress invoice was paid short or a discount was taken, the difference can be right; otherwise correct the amount paid in advance (BT-113).`,
    de: (a) => `Die Schlussrechnung ${a.final} zieht ${a.deducted} ab; ${a.list} in diesem Stapel haben ${a.expected} verlangt (Differenz ${a.diff}). Wurde ein Abschlag gekürzt oder mit Skonto gezahlt, kann die Differenz stimmen; sonst den bereits gezahlten Betrag (BT-113) berichtigen.`,
    fr: (a) => `La facture finale ${a.final} déduit ${a.deducted} ; ${a.list} dans ce lot ont demandé ${a.expected} (écart ${a.diff}). Si un acompte a été payé partiellement ou avec escompte, l'écart peut être juste ; sinon corriger le montant payé d'avance (BT-113).`,
    nl: (a) => `Eindfactuur ${a.final} trekt ${a.deducted} af; in deze batch werd voor ${a.list} ${a.expected} gevraagd (verschil ${a.diff}). Werd een voorschot gedeeltelijk of met korting betaald, dan kan het verschil kloppen; corrigeer anders het vooruitbetaalde bedrag (BT-113).`,
    pl: (a) => `Faktura końcowa ${a.final} odlicza ${a.deducted}; w tej partii zażądano ${a.expected} (${a.list}; różnica ${a.diff}). Jeśli zaliczkę zapłacono częściowo lub ze skontem, różnica może być prawidłowa; w przeciwnym razie popraw kwotę zapłaconą z góry (BT-113).`,
  },
  "PRO-JOB-004": {
    en: (a) => `Final invoice ${a.final} names ${a.missing} (BT-25), which is not in this batch. Check it together with the final invoice to have its deduction checked.`,
    de: (a) => `Die Schlussrechnung ${a.final} nennt ${a.missing} (BT-25), die nicht in diesem Stapel ist. Zusammen mit der Schlussrechnung prüfen, damit ihr Abzug geprüft wird.`,
    fr: (a) => `La facture finale ${a.final} cite ${a.missing} (BT-25), absente de ce lot. La contrôler avec la facture finale pour que sa déduction soit vérifiée.`,
    nl: (a) => `Eindfactuur ${a.final} noemt ${a.missing} (BT-25), die niet in deze batch zit. Controleer die samen met de eindfactuur, zodat de aftrek ervan gecontroleerd wordt.`,
    pl: (a) => `Faktura końcowa ${a.final} wskazuje fakturę ${a.missing} (BT-25), której nie ma w tej partii. Sprawdź ją razem z fakturą końcową, aby zweryfikować jej odliczenie.`,
  },
  "PRO-JOB-005": {
    en: (a) => `${a.progress} (same seller, buyer and currency, issued before the final invoice) is not named in final invoice ${a.final} (BT-25) and was not counted. If it belongs to this job, name it and deduct it.`,
    de: (a) => `${a.progress} (gleicher Verkäufer, Käufer und Währung, vor der Schlussrechnung ausgestellt) ist in der Schlussrechnung ${a.final} nicht genannt (BT-25) und wurde nicht mitgezählt. Gehört sie zu diesem Auftrag, sie nennen und abziehen.`,
    fr: (a) => `${a.progress} (même vendeur, acheteur et devise, émise avant la facture finale) n'est pas citée dans la facture finale ${a.final} (BT-25) et n'a pas été comptée. Si elle relève de ce marché, la citer et la déduire.`,
    nl: (a) => `${a.progress} (zelfde verkoper, koper en valuta, uitgereikt vóór de eindfactuur) wordt niet genoemd in eindfactuur ${a.final} (BT-25) en is niet meegeteld. Hoort ze bij dit werk, noem ze dan en trek ze af.`,
    pl: (a) => `${a.progress} (ten sam sprzedawca, nabywca i waluta, wystawiona przed fakturą końcową) nie jest wskazana w fakturze końcowej ${a.final} (BT-25) i nie została uwzględniona. Jeśli dotyczy tego zlecenia, wskaż ją i odlicz.`,
  },
  "PRO-JOB-006": {
    en: (a) => `Final invoice ${a.final} deducts ${a.expected}${a.how === "lines" ? " as minus lines" : ""}, what ${a.list} in this batch asked for.`,
    de: (a) => `Die Schlussrechnung ${a.final} zieht ${a.expected}${a.how === "lines" ? " als Minuspositionen" : ""} ab, was ${a.list} in diesem Stapel verlangt haben.`,
    fr: (a) => `La facture finale ${a.final} déduit ${a.expected}${a.how === "lines" ? " en lignes négatives" : ""}, ce que ${a.list} dans ce lot ont demandé.`,
    nl: (a) => `Eindfactuur ${a.final} trekt ${a.expected} af${a.how === "lines" ? " als minregels" : ""}, wat in deze batch voor ${a.list} werd gevraagd.`,
    pl: (a) => `Faktura końcowa ${a.final} odlicza ${a.expected}${a.how === "lines" ? " jako pozycje ujemne" : ""}, czyli tyle, ile zażądano w tej partii (${a.list}).`,
  },
};

const NAMES = {
  en: { one: "progress invoice", many: "progress invoices", and: "and" },
  de: { one: "Abschlagsrechnung", many: "die Abschlagsrechnungen", and: "und" },
  fr: { one: "la facture d'acompte", many: "les factures d'acompte", and: "et" },
  nl: { one: "voorschotfactuur", many: "de voorschotfacturen", and: "en" },
  pl: { one: "faktura zaliczkowa", many: "faktury zaliczkowe", and: "i" },
};

/** "Progress invoice N" at the start of a sentence (PRO-JOB-005). */
const PROGRESS_LABEL = { en: "Progress invoice", de: "Die Abschlagsrechnung", fr: "La facture d'acompte", nl: "Voorschotfactuur", pl: "Faktura zaliczkowa" };

/** @param {JobInvoice[]} list @param {Lang} l */
function named(list, l) {
  const n = NAMES[l];
  const nums = list.map((p) => p.number || p.file);
  const joined = nums.length > 1 ? `${nums.slice(0, -1).join(", ")} ${n.and} ${nums[nums.length - 1]}` : nums[0];
  return `${nums.length > 1 ? n.many : n.one} ${joined}`;
}

/**
 * The jobs in one batch: each final invoice (876, 877) with the progress invoices it settles.
 * @param {Array<{ file: string, invoice: any }>} docs the batch's files, parsed (invoice null when unreadable)
 * @param {{ lang?: string }} [opts]
 * @returns {Job[]}
 */
export function reconcileJobs(docs, opts = {}) {
  const lang = /** @type {Lang} */ (["de", "fr", "en", "nl", "pl"].includes(String(opts.lang)) ? opts.lang : "en");
  const l = lang;
  const readable = docs.filter((d) => d.invoice && typeof d.invoice === "object");
  const byNumber = new Map();
  for (const d of readable) {
    const n = String(d.invoice.invoice_number ?? "");
    if (n && !byNumber.has(n)) byNumber.set(n, d);
  }
  /** @type {Job[]} */
  const jobs = [];
  for (const d of readable) {
    const inv = d.invoice;
    if (!SETTLING.has(String(inv.document_code ?? ""))) continue;
    const currency = String(inv.currency ?? "");
    const refs = references(inv).filter((r) => r !== String(inv.invoice_number ?? ""));
    /** @type {typeof readable} */
    let settled;
    /** @type {string[]} */
    let missing = [];
    if (refs.length) {
      settled = refs.map((r) => byNumber.get(r)).filter((x) => x && x !== d);
      missing = refs.filter((r) => !byNumber.has(r));
    } else {
      const key = partyKey(inv);
      const date = String(inv.issue_date ?? "");
      settled = readable.filter((o) => o !== d && PROGRESS.has(String(o.invoice.document_code ?? "")) && partyKey(o.invoice) === key && (!date || !o.invoice.issue_date || String(o.invoice.issue_date) <= date));
    }
    const final = summary(d.file, inv);
    const prepaid = cents(inv.totals?.prepaid) ?? 0;
    const minusLines = (Array.isArray(inv.lines) ? inv.lines : []).reduce((s, /** @type {any} */ line) => {
      const c = cents(line?.net);
      return c !== null && c < 0 ? s - c : s;
    }, 0);
    const finalLabel = final.number || final.file;
    /** @type {JobFinding[]} */
    const findings = [];
    const say = (/** @type {string} */ rule, /** @type {"warning" | "information"} */ severity, /** @type {Record<string, string>} */ a) => findings.push({ rule, severity, message: TEXT[rule][l]({ final: finalLabel, ...a }) });
    for (const m of missing) say("PRO-JOB-004", "information", { missing: m });

    // Progress invoices of the same job left out of a final invoice that names others.
    if (refs.length) {
      const key = partyKey(inv);
      const date = String(inv.issue_date ?? "");
      for (const o of readable) {
        if (o === d || settled.includes(o) || !PROGRESS.has(String(o.invoice.document_code ?? "")) || partyKey(o.invoice) !== key) continue;
        if (date && o.invoice.issue_date && String(o.invoice.issue_date) > date) continue;
        say("PRO-JOB-005", "warning", { progress: `${PROGRESS_LABEL[l]} ${o.invoice.invoice_number || o.file}` });
      }
    }

    const other = settled.filter((o) => String(o.invoice.currency ?? "") !== currency);
    const counted = settled.filter((o) => !other.includes(o)).map((o) => summary(o.file, o.invoice));
    const dues = counted.map((p) => p.due ?? p.gross);
    const expected = counted.length && dues.every((x) => x !== null) ? dues.reduce((s, x) => s + /** @type {number} */ (x), 0) : null;
    const nets = counted.map((p) => p.net);
    const expectedNet = counted.length && nets.every((x) => x !== null) ? nets.reduce((s, x) => s + /** @type {number} */ (x), 0) : null;
    const deducted = prepaid > 0 ? prepaid : 0;
    // One cent of rounding per progress invoice is allowed.
    const close = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) <= counted.length;
    /** @type {Job["status"]} */
    let status = counted.length && !other.length ? "ok" : "incomplete";
    if (expected !== null && expected > 0 && !other.length) {
      const list = named(counted, l);
      const fmt = (/** @type {number} */ c) => money(c, currency, lang);
      if (deducted && close(deducted, expected)) say("PRO-JOB-006", "information", { list, expected: fmt(expected), how: "prepaid" });
      else if (!deducted && minusLines && expectedNet !== null && (close(minusLines, expectedNet) || close(minusLines, expected))) say("PRO-JOB-006", "information", { list, expected: fmt(expected), how: "lines" });
      else if (!deducted && !minusLines) { status = "check"; say("PRO-JOB-001", "warning", { list, expected: fmt(expected) }); }
      else if (deducted && expectedNet !== null && expectedNet !== expected && close(deducted, expectedNet)) {
        status = "check";
        say("PRO-JOB-002", "warning", { list, deducted: fmt(deducted), expected: fmt(expected), diff: fmt(expected - deducted) });
      } else {
        status = "check";
        const shown = deducted || minusLines;
        say("PRO-JOB-003", "warning", { list, deducted: fmt(shown), expected: fmt(expected), diff: fmt(shown - expected) });
      }
    }
    if (findings.some((f) => f.severity === "warning")) status = "check";
    jobs.push({ final: { ...final, prepaid, minusLines }, settles: counted, missing, expected, expectedNet, deducted, status, findings });
  }
  return jobs;
}

/**
 * The stored form of a batch's jobs (pro/store.mjs Run.jobs), for the history and the dashboard.
 * @param {Job[]} jobs @returns {RunJob[]}
 */
export function runJobsOf(jobs) {
  return jobs.map((j) => ({
    file: j.final.file,
    status: j.status,
    rules: [...new Set(j.findings.map((f) => f.rule))],
    settles: j.settles.map((p) => p.file),
    missing: j.missing.length,
  }));
}
