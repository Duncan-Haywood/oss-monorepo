// @ts-check
// Explain each finding in plain German, French, English, Dutch or (for the KSeF rules) Polish. Proprietary (see ../LICENSE, part 2).
//
// Order: (1) a deterministic template per rule id (explain-catalog.mjs); (1b) for an official
// CEN, KoSIT, Peppol or French rule id, the explanation from our public rule page
// (explain-catalog-official.mjs, 239 rules, linked); (1c) for the EN 16931 syntax-binding rule
// families (UBL-CR, CII-SR, CII-DT, UBL-DT, UBL-SR, BR-DEC: about 1,300 ids saying the same thing about
// different elements), one text per family filled with the name the official message gives
// (explain-families.mjs); (2) for the long tail (anything without a
// template) the model, through the `llm`
// port, clearly marked `source: "llm"`; (3) when no model is configured, the call fails, or the
// output does not pass the guard, the checker's own English text, marked `source: "checker"`.
//
// The explanation never changes a finding: rule, severity and the pass/fail verdict come from
// the deterministic checker only. The guard rejects model output that introduces a number the
// finding does not contain, or that tells the reader the invoice is valid.
import { SEVERITY_TEMPLATES, TEMPLATES, extractParams, fill, normaliseLang } from "./explain-catalog.mjs";
import { OFFICIAL_TEMPLATES } from "./explain-catalog-official.mjs";
import { familyExplanation } from "./explain-families.mjs";

/** @typedef {import("./explain-catalog.mjs").Lang} Lang */
/** @typedef {{ rule: string, message: string, fix?: string, path?: string, severity?: string }} Finding */
/**
 * @typedef {{
 *   lang: Lang, source: "template" | "llm" | "checker", title: string, action: string,
 *   notice?: string, url?: string
 * }} Explanation
 */

export const LLM_NOTICE = {
  en: "Machine-written explanation (AI). The rule message from the checker is authoritative.",
  de: "Automatisch formulierte Erklärung (KI). Maßgeblich ist die Regelmeldung des Prüfprogramms.",
  fr: "Explication rédigée automatiquement (IA). Le message de la règle fait foi.",
  nl: "Automatisch geschreven uitleg (AI). De melding van de regel uit het controleprogramma is doorslaggevend.",
  pl: "Wyjaśnienie napisane automatycznie (AI). Rozstrzyga komunikat reguły z programu sprawdzającego.",
};

export const CHECKER_NOTICE = {
  en: "No plain-language text for this rule yet; this is the checker's own message.",
  de: "Für diese Regel gibt es noch keinen Klartext; dies ist die Originalmeldung des Prüfprogramms (Englisch).",
  fr: "Pas encore de texte simplifié pour cette règle ; voici le message d'origine du contrôleur (en anglais).",
  nl: "Voor deze regel is er nog geen uitleg in gewone taal; dit is de oorspronkelijke melding van het controleprogramma (in het Engels).",
  pl: "Dla tej reguły nie ma jeszcze prostego wyjaśnienia; to oryginalny komunikat programu sprawdzającego (po angielsku).",
};

/**
 * For a checker message that is not in English: KoSIT's XRechnung rules (BR-DE-*, BR-DEX-*,
 * BR-TMP-*) write theirs in German, so the notice does not say which language it is in.
 */
export const CHECKER_NOTICE_ORIGINAL = {
  en: "No plain-language text for this rule yet; this is the checker's own message.",
  de: "Für diese Regel gibt es noch keinen Klartext; dies ist die Originalmeldung des Prüfprogramms.",
  fr: "Pas encore de texte simplifié pour cette règle ; voici le message d'origine du contrôleur.",
  nl: "Voor deze regel is er nog geen uitleg in gewone taal; dit is de oorspronkelijke melding van het controleprogramma.",
  pl: "Dla tej reguły nie ma jeszcze prostego wyjaśnienia; to oryginalny komunikat programu sprawdzającego.",
};

/** KoSIT's XRechnung rule ids, whose official messages are German. @param {string} rule */
const germanMessage = (rule) => /^BR-(DE|DEX|TMP)-/.test(rule);

/**
 * An official rule explained from our public rule page: a general text, so any figures in it are
 * worked examples, not this invoice's values (those are in the checker's message shown beside it).
 */
export const OFFICIAL_NOTICE = {
  en: "General explanation of this rule from our public rule reference; any figures in it are examples. Your invoice's own values are in the checker's text.",
  de: "Allgemeine Erklärung dieser Regel aus unserer öffentlichen Regelübersicht; Zahlen darin sind Beispiele. Die Werte Ihrer Rechnung stehen im Text des Prüfprogramms.",
  fr: "Explication générale de cette règle, tirée de notre référence publique des règles ; les chiffres cités sont des exemples. Les valeurs de votre facture figurent dans le texte du contrôleur.",
  nl: "Algemene uitleg van deze regel uit ons openbaar regeloverzicht; bedragen daarin zijn voorbeelden. De waarden van uw factuur staan in de tekst van de controle.",
  pl: "Ogólne wyjaśnienie tej reguły z naszego publicznego opisu reguł; liczby w nim to przykłady. Wartości z Państwa faktury są w tekście walidatora.",
};

/** Where the public rule pages are served (the free edition's site). */
export const RULE_PAGE_ORIGIN = "https://marisstella.app/einvoice-preflight/rules/";

/** A request for a rule whose template has no text in that language gets the English template, marked. */
export const ENGLISH_ONLY_NOTICE = {
  de: "Die Erklärung dieser Regel gibt es bisher nur auf Englisch.",
  fr: "L'explication de cette règle n'existe pour l'instant qu'en anglais.",
  nl: "De uitleg van deze regel is voorlopig alleen in het Engels beschikbaar.",
  pl: "Wyjaśnienie tej reguły jest na razie dostępne tylko po angielsku.",
};

const SYSTEM = [
  "You explain e-invoice validation findings to small-business owners and their accountants in Germany, France, Belgium, the Netherlands and Poland.",
  "A deterministic validator (EN 16931, XRechnung, Peppol, French CTC rules, Poland's KSeF FA(3)) has already decided the invoice fails this rule.",
  "You never judge whether the invoice is valid and never contradict the finding. You only restate it plainly.",
  "Write in the requested language (de: formal 'Sie'; fr: 'vous'; nl: formal 'u'; pl: polite impersonal or 'Państwo'; en: plain English).",
  "title: one sentence saying what is wrong and why a receiver cares. action: one or two sentences saying what to change.",
  "Use only facts present in the input. Do not add numbers, codes, dates, laws or amounts that are not in the input.",
  "If the input is unclear, say what field to check rather than guessing.",
].join("\n");

const SCHEMA = {
  type: "object",
  properties: { title: { type: "string" }, action: { type: "string" } },
  required: ["title", "action"],
  additionalProperties: false,
};

const MAX_LLM_CALLS_PER_REQUEST = 12;

/** @param {string} s */
const numbersIn = (s) => new Set((s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => x.replace(",", ".")));

const VALIDITY_CLAIM = /(?<![\p{L}])(is valid|is compliant|passes|ist gültig|ist korrekt|ist konform|est valide|est conforme|is geldig|is correct|is in orde|voldoet(?!\s+niet)|jest poprawna|jest prawidłowa|jest zgodna|jest ważna)(?![\p{L}])/iu;

/**
 * Accept model output only if it is two short strings, adds no number the finding lacks and
 * makes no validity claim.
 * @param {unknown} data @param {Finding} finding
 * @returns {{ title: string, action: string } | null}
 */
export function guardLlmOutput(data, finding) {
  if (!data || typeof data !== "object") return null;
  const { title, action } = /** @type {{ title?: unknown, action?: unknown }} */ (data);
  if (typeof title !== "string" || typeof action !== "string") return null;
  if (!title.trim() || !action.trim() || title.length > 400 || action.length > 600) return null;
  const allowed = numbersIn(`${finding.rule} ${finding.message} ${finding.fix ?? ""} ${finding.path ?? ""}`);
  for (const n of numbersIn(`${title} ${action}`)) if (!allowed.has(n)) return null;
  if (VALIDITY_CLAIM.test(`${title} ${action}`)) return null;
  return { title: title.trim(), action: action.trim() };
}

/** @param {Finding} finding @param {Lang} lang @returns {Explanation | null} */
export function templateExplanation(finding, lang) {
  const own = (/** @type {object} */ o, /** @type {string | undefined} */ k) => (k && Object.hasOwn(o, k) ? /** @type {any} */ (o)[k] : undefined);
  const t = own(own(SEVERITY_TEMPLATES, finding.rule) ?? {}, finding.severity) || own(TEMPLATES, finding.rule);
  if (!t) return officialExplanation(finding, lang) ?? familyExplanation(finding, lang);
  const params = extractParams(finding);
  const pair = t[lang];
  if (!pair) {
    const [title, action] = t.en;
    const notice = ENGLISH_ONLY_NOTICE[/** @type {Exclude<Lang, "en">} */ (lang)];
    return { lang, source: "template", title: fill(title, params, "en"), action: fill(action, params, "en"), notice };
  }
  const [title, action] = pair;
  return { lang, source: "template", title: fill(title, params, lang), action: fill(action, params, lang) };
}

/**
 * An official rule's explanation from the public rule page's text, in the reader's language when
 * the page exists in it, else in English with a notice; linked to the page in the language shown.
 * The text is used as written (no placeholders), so nothing from the invoice is put into it.
 * @param {Finding} finding @param {Lang} lang @returns {Explanation | null}
 */
export function officialExplanation(finding, lang) {
  if (!Object.hasOwn(OFFICIAL_TEMPLATES, finding.rule)) return null;
  const t = OFFICIAL_TEMPLATES[finding.rule];
  const shown = lang === "pl" ? undefined : t[lang];
  const pageLang = shown ? lang : "en";
  const [title, action] = shown ?? t.en;
  const notice = shown
    ? OFFICIAL_NOTICE[lang]
    : `${OFFICIAL_NOTICE[lang]} ${ENGLISH_ONLY_NOTICE[/** @type {Exclude<Lang, "en">} */ (lang)]}`;
  const url = `${RULE_PAGE_ORIGIN}${pageLang}/${(t.page ?? finding.rule).toLowerCase()}`;
  return { lang, source: "template", title, action, notice, url };
}

/**
 * A cache shared across requests (explanations are per rule, message and language, never per
 * customer data beyond the checker's message). Any Map-like object works.
 * @typedef {{ get(key: string): Explanation | undefined, set(key: string, value: Explanation): unknown }} ExplainCache
 */

/**
 * @param {Finding[]} findings
 * @param {{ lang?: string, llm?: import("./llm.mjs").Llm | null, cache?: ExplainCache, onLlmCall?: () => void }} opts
 * @returns {Promise<Array<Finding & { explanation: Explanation }>>}
 */
export async function explainFindings(findings, opts = {}) {
  const lang = normaliseLang(opts.lang);
  const cache = opts.cache ?? new Map();
  let llmCalls = 0;
  const out = [];
  for (const finding of findings) {
    const fromTemplate = templateExplanation(finding, lang);
    if (fromTemplate) {
      out.push({ ...finding, explanation: fromTemplate });
      continue;
    }
    const key = `${lang}\u0000${finding.rule}\u0000${finding.message}\u0000${finding.fix ?? ""}`;
    const cached = cache.get(key);
    if (cached) {
      out.push({ ...finding, explanation: cached });
      continue;
    }
    /** @type {Explanation | null} */
    let explanation = null;
    if (opts.llm && llmCalls < MAX_LLM_CALLS_PER_REQUEST) {
      llmCalls++;
      opts.onLlmCall?.();
      try {
        const { data } = await opts.llm.complete({
          purpose: "explain.rule",
          system: SYSTEM,
          prompt: JSON.stringify({ rule: finding.rule, message: finding.message, fix: finding.fix ?? "", lang }),
          schema: SCHEMA,
          maxTokens: 1500,
        });
        const ok = guardLlmOutput(data, finding);
        if (ok) {
          explanation = { lang, source: "llm", ...ok, notice: LLM_NOTICE[lang] };
          cache.set(key, explanation);
        }
      } catch {
        explanation = null;
      }
    }
    explanation ??= {
      lang,
      source: "checker",
      title: finding.message,
      action: finding.fix ?? "",
      ...(lang === "en" ? {} : { notice: (germanMessage(finding.rule) ? CHECKER_NOTICE_ORIGINAL : CHECKER_NOTICE)[lang] }),
    };
    out.push({ ...finding, explanation });
  }
  return out;
}
