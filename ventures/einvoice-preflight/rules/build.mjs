// Writes one page per e-invoice validation rule in English, German and French
// (rules/en/, rules/de/, rules/fr/), and in Dutch (rules/nl/) for the rules whose
// entry has an "nl" explanation (the EN 16931 and Peppol rules: BR-DE rules are
// German-only), plus a hub page per language, from the
// explanations in rules/data/*.json and the official rule text in ../plain/:
//   node rules/build.mjs
// rules.test.mjs fails when a committed page is not what this writes, and when a
// rule id is not in the official rule set version cited on its page.
//
// The official message and severity are read from the compiled official
// Schematron (../plain/<set>-ubl.json, -cii.json; ../build-plain-rules.mjs), so
// they cannot drift from what the checker runs. The explanation, causes, fix and
// XML snippet are this project's own words (rules/data/SCHEMA.md).
import { mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

const here = new URL("./", import.meta.url);
const plain = new URL("../plain/", import.meta.url);
export const LANGS = ["en", "de", "fr", "nl"];
// Every rule is explained in these; the rest of LANGS are optional per entry.
export const REQUIRED_LANGS = ["en", "de", "fr"];
/** The languages a rule has a page in, in LANGS order. */
// A source may narrow that: France's BR-FR rules concern French invoices, so English and French.
export const requiredLangs = (rule) => (Object.hasOwn(SOURCES, rule.source) && SOURCES[rule.source].required) || REQUIRED_LANGS;
export const langsOf = (rule) => LANGS.filter((l) => requiredLangs(rule).includes(l) || Object.hasOwn(rule, l));
const ORIGIN = "https://example.invalid/einvoice-preflight/rules/";
// The form the site serves (platform/pages/served-path.mjs): no ".html", "dir/" for an index.
const served = (p) => p.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "");

// Each cited source, the release it is, and the upstream commit the compiled set was
// built from. rules.test.mjs checks the commit against ../plain/manifest.json, so a
// rebuild of the rule sets fails the test until the citation here is updated.
export const SOURCES = {
  en16931: {
    sets: ["en16931-ubl", "en16931-cii"],
    commit: "6e35e0ab8b09eb183f7d84b282e24ef95f9f5715",
    name: "CEN/TC 434 EN 16931 validation artefacts",
    version: "validation-1.3.17",
    licence: "EUPL-1.2",
    url: "https://github.com/ConnectingEurope/eInvoicing-EN16931/tree/validation-1.3.17",
    label: "EN 16931",
  },
  xrechnung: {
    sets: ["xrechnung-ubl", "xrechnung-cii"],
    // Master one commit after the v2.6.0 tag (217c6cb); that commit changed only
    // CHANGELOG.md and build.xml, so the rules are v2.6.0's.
    commit: "7e3ddbe224674427fd174a8406635708b0d50ed1",
    name: "KoSIT XRechnung Schematron",
    version: "v2.6.0 (for XRechnung 3.0)",
    licence: "Apache-2.0",
    url: "https://github.com/itplr-kosit/xrechnung-schematron/tree/v2.6.0",
    label: "XRechnung",
  },
  peppol: {
    sets: ["peppol-ubl", "peppol-cii"],
    commit: "38d693d71d28d813781323a6ca97324edcc4d239",
    name: "OpenPeppol BIS Billing 3 rules",
    version: "3.0.22",
    licence: "MPL-2.0",
    url: "https://github.com/OpenPEPPOL/peppol-bis-invoice-3/tree/3.0.22",
    label: "Peppol BIS",
  },
  // France's rules for the 2026 reform, which the approved platforms (plateformes agréées) apply.
  // One page per rule code as FNFE writes it at the head of the message ("BR-FR-12"); the check ids
  // under it ("BR-FR-12_BT-49") are grouped by that code, not by id prefix, since one check's id and
  // message disagree (BR-FR-08_BT-151-2 says BR-FR-15).
  brfr: {
    sets: ["cius-fr-ubl", "cius-fr-cii"],
    commit: "97ba0f3d4ef2abed5780e9490d5c3a2be832ab1d",
    name: "FNFE-MPE BR-FR rules (XP Z12-012)",
    version: "1.4.0.04",
    licence: "Apache-2.0",
    url: "https://github.com/fnfempe/France_RFE/tree/97ba0f3d4ef2abed5780e9490d5c3a2be832ab1d",
    label: "France (BR-FR)",
    byCode: true,
    messageLang: "fr",
    required: ["en", "fr"],
    checker: "?profil=france#drop",
  },
};

const T = {
  en: {
    htmlLang: "en", eyebrow: "E-invoice rule explained", official: "Official message", severity: "Severity",
    sev: { fatal: "Error (the invoice is rejected)", warning: "Warning (should be fixed; not a rejection on its own)", information: "Information (a hint, not an error)" },
    syntaxes: "Checked in", terms: "Business terms", meaningQ: (id) => `What does ${id} mean?`, causes: "Usual causes",
    fixQ: (id) => `How do I fix ${id}?`, snippet: "Corrected XML (minimal example we wrote)", snippetNote: "Example values only. Put the elements in place of, or beside, what your file has; element order matters in both syntaxes.",
    check: "Check your file for free", checkText: "The free checker runs the official EN 16931, XRechnung and Peppol rules in your browser. Your file is not uploaded.",
    checkTextFr: "The free checker runs FNFE-MPE's BR-FR rules and the official EN 16931 rules in your browser; this link opens it with the French rules ticked. Your file is not uploaded.",
    translation: "English translation (ours, not FNFE-MPE's)",
    checkLink: "Open the free checker", paid: "Fix-and-explain for accountants and invoicing teams", paidText: "A paid service that explains every failed rule in plain German, French, Dutch or English and proposes a corrected file is in development.",
    paidLink: "Early access", paidState: "In development — early access", source: "Source", sourceText: (s, c) => `Rule id and official message from the ${s.name}, ${s.version} (${s.licence}), compiled from upstream commit ${c.slice(0, 7)}. The explanation, causes, fix and XML on this page are our own, not the rule publisher's.`,
    disclaimer: "<strong>Not tax or legal advice.</strong> This page explains what a validation rule checks and how to make a file pass it. It does not say which VAT treatment applies to your sale; ask a tax adviser. <strong>No warranty:</strong> provided free and as-is; check the result before you rely on it.",
    hubTitle: "E-invoice validation errors explained: XRechnung, EN 16931, Peppol", hubH1: "E-invoice validation errors, explained",
    hubLede: (n) => `${n} validation rules that reject or flag e-invoices, each with what it means, the usual causes, how to fix it and a corrected XML snippet. Rule ids and messages come from the official rule sets cited on each page.`,
    hubDesc: (n) => `What ${n} XRechnung (BR-DE), EN 16931 (BR-CO, BR-S) and Peppol (PEPPOL-EN16931) e-invoice errors mean and how to fix them, with corrected XML.`,
    groups: { xrechnung: "XRechnung (Germany, BR-DE)", en16931: "EN 16931 core rules (all EU e-invoices)", peppol: "Peppol BIS Billing 3", brfr: "France, 2026 reform (BR-FR)" },
    hubFaq: [["Where do these rule ids come from?", "From the official validation artefacts: the KoSIT XRechnung Schematron for BR-DE rules, the CEN/TC 434 EN 16931 validation artefacts for BR- rules, and OpenPeppol's BIS Billing 3 rules for PEPPOL- rules. Each page names the release and links it."], ["Is a warning a rejection?", "No. A rule with severity warning or information does not reject the invoice on its own in the official rule sets, but a receiving platform may be stricter. An error (fatal) rejects it."]],
    licence: "Our code and explanations are FSL-1.1-MIT-licensed. Official rule messages are quoted under their publishers' licences (EUPL-1.2, Apache-2.0, MPL-2.0), named on each page.",
    others: "Other languages", titleTail: "explained", back: "All rules",
  },
  de: {
    htmlLang: "de", eyebrow: "E-Rechnungs-Prüfregel erklärt", official: "Offizielle Meldung", severity: "Schweregrad",
    sev: { fatal: "Fehler (die Rechnung wird abgewiesen)", warning: "Warnung (sollte behoben werden; allein kein Abweisungsgrund)", information: "Hinweis (kein Fehler)" },
    syntaxes: "Geprüft in", terms: "Geschäftsbegriffe", meaningQ: (id) => `Was bedeutet ${id}?`, causes: "Typische Ursachen",
    fixQ: (id) => `Wie behebe ich ${id}?`, snippet: "Korrigiertes XML (minimales Beispiel von uns)", snippetNote: "Nur Beispielwerte. Ersetzen oder ergänzen Sie die Elemente in Ihrer Datei; die Reihenfolge der Elemente ist in beiden Syntaxen vorgeschrieben.",
    check: "Datei kostenlos prüfen", checkText: "Der kostenlose Prüfer führt die offiziellen Regeln für EN 16931, XRechnung und Peppol in Ihrem Browser aus. Ihre Datei wird nicht hochgeladen.",
    checkLink: "Zum kostenlosen Prüfer", paid: "Prüfen und erklären für Steuerberater und Rechnungsteams", paidText: "Ein kostenpflichtiger Dienst, der jede verletzte Regel verständlich auf Deutsch, Französisch, Niederländisch oder Englisch erklärt und eine korrigierte Datei vorschlägt, ist in Entwicklung.",
    paidLink: "Frühen Zugang anfragen", paidState: "In Entwicklung — früher Zugang", source: "Quelle", sourceText: (s, c) => `Regel-ID und offizielle Meldung aus: ${s.name}, ${s.version} (${s.licence}), kompiliert aus dem Upstream-Commit ${c.slice(0, 7)}. Erklärung, Ursachen, Lösung und XML auf dieser Seite stammen von uns, nicht vom Herausgeber der Regel.`,
    disclaimer: "<strong>Keine Steuer- oder Rechtsberatung.</strong> Diese Seite erklärt, was eine Prüfregel kontrolliert und wie eine Datei sie besteht. Sie sagt nicht, welche umsatzsteuerliche Behandlung für Ihren Umsatz gilt; fragen Sie dazu Ihre Steuerberatung. <strong>Ohne Gewähr (no warranty):</strong> kostenlos und wie besehen; prüfen Sie das Ergebnis, bevor Sie sich darauf verlassen.",
    hubTitle: "E-Rechnung Fehlermeldungen erklärt: XRechnung, EN 16931, Peppol", hubH1: "Fehlermeldungen bei E-Rechnungen, erklärt",
    hubLede: (n) => `${n} Prüfregeln, an denen E-Rechnungen scheitern oder die sie beanstanden, jeweils mit Bedeutung, typischen Ursachen, Lösung und korrigiertem XML-Ausschnitt. Regel-IDs und Meldungen stammen aus den offiziellen Regelwerken, die auf jeder Seite genannt sind.`,
    hubDesc: (n) => `Was ${n} Fehler bei XRechnung (BR-DE), EN 16931 (BR-CO, BR-S) und Peppol (PEPPOL-EN16931) bedeuten und wie Sie sie beheben, mit korrigiertem XML.`,
    groups: { xrechnung: "XRechnung (Deutschland, BR-DE)", en16931: "EN 16931 Grundregeln (alle E-Rechnungen in der EU)", peppol: "Peppol BIS Billing 3", brfr: "Frankreich, Reform 2026 (BR-FR)" },
    hubFaq: [["Woher stammen diese Regel-IDs?", "Aus den offiziellen Prüfartefakten: dem XRechnung-Schematron der KoSIT für BR-DE-Regeln, den EN-16931-Validierungsartefakten von CEN/TC 434 für BR-Regeln und den BIS-Billing-3-Regeln von OpenPeppol für PEPPOL-Regeln. Jede Seite nennt die Version und verlinkt sie."], ["Ist eine Warnung eine Abweisung?", "Nein. Eine Regel mit dem Schweregrad Warnung oder Hinweis weist die Rechnung in den offiziellen Regelwerken nicht allein ab, eine empfangende Plattform kann aber strenger sein. Ein Fehler (fatal) führt zur Abweisung."]],
    licence: "Unser Code und unsere Erklärungen stehen unter der Lizenz FSL-1.1-MIT. Offizielle Regelmeldungen werden unter den Lizenzen ihrer Herausgeber zitiert (EUPL-1.2, Apache-2.0, MPL-2.0), die auf jeder Seite genannt sind.",
    others: "Andere Sprachen", titleTail: "erklärt", back: "Alle Regeln",
  },
  fr: {
    htmlLang: "fr", eyebrow: "Règle de facture électronique expliquée", official: "Message officiel", severity: "Gravité",
    sev: { fatal: "Erreur (la facture est rejetée)", warning: "Avertissement (à corriger ; pas un rejet à lui seul)", information: "Information (une indication, pas une erreur)" },
    syntaxes: "Vérifiée en", terms: "Termes métier", meaningQ: (id) => `Que signifie ${id} ?`, causes: "Causes fréquentes",
    fixQ: (id) => `Comment corriger ${id} ?`, snippet: "XML corrigé (exemple minimal rédigé par nous)", snippetNote: "Valeurs d'exemple uniquement. Remplacez ou complétez les éléments de votre fichier ; l'ordre des éléments est imposé dans les deux syntaxes.",
    check: "Vérifier votre fichier gratuitement", checkText: "Le vérificateur gratuit exécute les règles officielles EN 16931, XRechnung et Peppol dans votre navigateur. Votre fichier n'est pas envoyé.",
    checkTextFr: "Le vérificateur gratuit exécute les règles BR-FR de FNFE-MPE et les règles officielles EN 16931 dans votre navigateur ; ce lien l'ouvre avec les règles françaises cochées. Votre fichier n'est pas envoyé.",
    checkLink: "Ouvrir le vérificateur gratuit", paid: "Corriger et expliquer, pour les experts-comptables et les équipes de facturation", paidText: "Un service payant qui explique chaque règle en échec en français, en allemand, en néerlandais ou en anglais clair et propose un fichier corrigé est en cours de développement.",
    paidLink: "Accès anticipé", paidState: "En développement — accès anticipé", source: "Source", sourceText: (s, c) => `Identifiant et message officiel de la règle : ${s.name}, ${s.version} (${s.licence}), compilés depuis le commit amont ${c.slice(0, 7)}. L'explication, les causes, la correction et le XML de cette page sont les nôtres, pas ceux de l'éditeur de la règle.`,
    disclaimer: "<strong>Ni conseil fiscal ni conseil juridique.</strong> Cette page explique ce que vérifie une règle de validation et comment faire passer un fichier. Elle ne dit pas quel régime de TVA s'applique à votre vente ; demandez à votre expert-comptable. <strong>Sans garantie (no warranty) :</strong> gratuit et fourni en l'état ; vérifiez le résultat avant de vous y fier.",
    hubTitle: "Erreurs de facture électronique expliquées : BR-FR, EN 16931, Peppol", hubH1: "Erreurs de validation des factures électroniques, expliquées",
    hubLede: (n) => `${n} règles de validation qui rejettent ou signalent des factures électroniques, chacune avec sa signification, ses causes fréquentes, sa correction et un extrait XML corrigé. Les identifiants et messages viennent des référentiels officiels cités sur chaque page.`,
    hubDesc: (n) => `Ce que signifient ${n} erreurs BR-FR, XRechnung (BR-DE), EN 16931 (BR-CO, BR-S) et Peppol et comment les corriger, avec XML corrigé.`,
    groups: { xrechnung: "XRechnung (Allemagne, BR-DE)", en16931: "Règles de base EN 16931 (toutes les factures électroniques de l'UE)", peppol: "Peppol BIS Billing 3", brfr: "France, réforme 2026 (BR-FR)" },
    hubFaq: [["D'où viennent ces identifiants de règles ?", "Des artefacts de validation officiels : le Schematron XRechnung de la KoSIT pour les règles BR-DE, les artefacts de validation EN 16931 du CEN/TC 434 pour les règles BR-, et les règles BIS Billing 3 d'OpenPeppol pour les règles PEPPOL-. Chaque page cite la version et donne le lien."], ["Un avertissement est-il un rejet ?", "Non. Dans les référentiels officiels, une règle de gravité avertissement ou information ne rejette pas la facture à elle seule, mais une plateforme destinataire peut être plus stricte. Une erreur (fatal) la rejette."]],
    licence: "Notre code et nos explications sont sous licence FSL-1.1-MIT. Les messages officiels des règles sont cités sous la licence de leur éditeur (EUPL-1.2, Apache-2.0, MPL-2.0), indiquée sur chaque page.",
    others: "Autres langues", titleTail: "expliquée", back: "Toutes les règles",
  },
  nl: {
    htmlLang: "nl", eyebrow: "E-factuurregel uitgelegd", official: "Officiële melding", severity: "Ernst",
    sev: { fatal: "Fout (de factuur wordt geweigerd)", warning: "Waarschuwing (best oplossen; op zich geen weigering)", information: "Informatie (een hint, geen fout)" },
    syntaxes: "Gecontroleerd in", terms: "Bedrijfstermen", meaningQ: (id) => `Wat betekent ${id}?`, causes: "Gebruikelijke oorzaken",
    fixQ: (id) => `Hoe los ik ${id} op?`, snippet: "Gecorrigeerde XML (minimaal voorbeeld van ons)", snippetNote: "Alleen voorbeeldwaarden. Vervang of vul de elementen in uw bestand aan; de volgorde van de elementen ligt in beide syntaxen vast.",
    check: "Controleer uw bestand gratis", checkText: "De gratis controle voert de officiële regels voor EN 16931, XRechnung en Peppol uit in uw browser. Uw bestand wordt niet geüpload.",
    checkLink: "Open de gratis controle", paid: "Controleren en uitleggen, voor boekhouders en factuurteams", paidText: "Een betaalde dienst die elke geschonden regel in gewoon Nederlands, Duits, Frans of Engels uitlegt en een gecorrigeerd bestand voorstelt, is in ontwikkeling.",
    paidLink: "Vroege toegang", paidState: "In ontwikkeling — vroege toegang", source: "Bron", sourceText: (s, c) => `Regel-ID en officiële melding uit: ${s.name}, ${s.version} (${s.licence}), gecompileerd uit upstream-commit ${c.slice(0, 7)}. De uitleg, oorzaken, oplossing en XML op deze pagina zijn van ons, niet van de uitgever van de regel.`,
    disclaimer: "<strong>Geen fiscaal of juridisch advies.</strong> Deze pagina legt uit wat een validatieregel controleert en hoe een bestand die regel doorstaat. Ze zegt niet welke btw-behandeling op uw verkoop van toepassing is; vraag dat aan uw boekhouder of belastingadviseur. <strong>Zonder garantie (no warranty):</strong> gratis en zoals het is; controleer het resultaat voordat u erop vertrouwt.",
    hubTitle: "E-factuur foutmeldingen uitgelegd: Peppol BIS en EN 16931", hubH1: "Foutmeldingen bij e-facturen, uitgelegd",
    hubLede: (n) => `${n} validatieregels waarop e-facturen worden geweigerd of gemarkeerd, elk met wat de regel betekent, de gebruikelijke oorzaken, de oplossing en een gecorrigeerd XML-fragment. Regel-ID's en meldingen komen uit de officiële regelsets die op elke pagina worden genoemd. De Duitse XRechnung-regels (BR-DE) staan alleen in het Duits, Frans en Engels.`,
    hubDesc: (n) => `Wat ${n} foutmeldingen bij Peppol BIS (PEPPOL-EN16931) en EN 16931 (BR-CO, BR-S) e-facturen betekenen en hoe u ze oplost, met gecorrigeerde XML.`,
    groups: { xrechnung: "XRechnung (Duitsland, BR-DE)", en16931: "Basisregels EN 16931 (alle e-facturen in de EU)", peppol: "Peppol BIS Billing 3", brfr: "Frankrijk, hervorming 2026 (BR-FR)" },
    hubFaq: [["Waar komen deze regel-ID's vandaan?", "Uit de officiële validatieartefacten: de EN 16931-validatieartefacten van CEN/TC 434 voor de BR-regels en de BIS Billing 3-regels van OpenPeppol voor de PEPPOL-regels. Elke pagina noemt de versie en linkt ernaar."], ["Is een waarschuwing een weigering?", "Nee. Een regel met ernst waarschuwing of informatie weigert de factuur in de officiële regelsets niet op zich, maar een ontvangend platform of accesspoint kan strenger zijn. Een fout (fatal) leidt tot weigering."]],
    licence: "Onze code en uitleg vallen onder de licentie FSL-1.1-MIT. Officiële regelmeldingen worden geciteerd onder de licentie van hun uitgever (EUPL-1.2, Apache-2.0, MPL-2.0), die op elke pagina wordt genoemd.",
    others: "Andere talen", titleTail: "uitgelegd", back: "Alle regels",
  },
};
/** The cited source of a rule; throws on an unknown key (a prototype name included). */
export const sourceOf = (key) => {
  if (!Object.hasOwn(SOURCES, key)) throw new Error(`unknown rule source "${key}"`);
  return SOURCES[key];
};
const LANG_NAME = { en: "English", de: "Deutsch", fr: "Français", nl: "Nederlands" };

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const slugOf = (id) => id.toLowerCase();
// Same tidying as the checker's report: no "[ID]-" prefix.
export const tidy = (t) => t.replace(/^\[[^\]]+\]\s*[-:,]*\s*/, "").replace(/\s+/g, " ").trim();
// FNFE's BR-FR messages also lose an unbracketed code head ("BR-FR-05/BT-22 :", one "[BR-FR-02/BT-1 :"
// with no closing bracket) and the "current value" clause the compiled set leaves empty: the same
// tidying as the checker's report (plain-schematron.mjs), so a pasted message matches the page.
export const tidyFr = (t) => tidy(t.replace(/^\[[^\]]+\]\s*[-:,]*\s*/, "").replace(/^(?:\w{1,20} : )?\[?BR-FR[^:]{0,40}:\s*/, "").replace(/\s*(?:Current value|Valeur actuelle)\s*:\s*""\.?/g, ""));
/** The rule code a BR-FR message opens with ("[BR-FR-01/BT-1] :" -> "BR-FR-01"), else the check id. */
export const brfrCode = (c) => c.text.match(/^\[?(BR-FR-(?:[A-Z]+-)?\d+)/)?.[1] || c.id;
const ruleOrder = (id) => id.replace(/\d+/g, (d) => d.padStart(4, "0"));

/** Every check in a compiled set, by id: { flag, text }[] (a rule id can have several checks). */
const setCache = new Map();
export function officialChecks(set) {
  if (!setCache.has(set)) {
    const byId = new Map();
    const file = new URL(`${set}.json`, plain);
    const byCode = Object.values(SOURCES).some((s) => s.byCode && s.sets.includes(set));
    if (existsSync(file)) {
      for (const p of JSON.parse(readFileSync(file, "utf8")).patterns) for (const r of p.rules) for (const c of r.checks) {
        const key = byCode ? brfrCode(c) : c.id;
        if (!byId.has(key)) byId.set(key, []);
        byId.get(key).push(byCode ? { flag: c.flag, text: tidyFr(c.text), en: c.en ? tidyFr(c.en) : undefined, id: c.id } : { flag: c.flag, text: tidy(c.text) });
      }
    }
    setCache.set(set, byId);
  }
  return setCache.get(set);
}

export function loadRules() {
  const dir = new URL("data/", here);
  const rules = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
    for (const r of JSON.parse(readFileSync(new URL(f, dir), "utf8"))) rules.push({ ...r, file: f });
  }
  return rules.sort((a, b) => Object.keys(SOURCES).indexOf(a.source) - Object.keys(SOURCES).indexOf(b.source) || ruleOrder(a.id).localeCompare(ruleOrder(b.id)));
}

/** The official facts of a rule: the syntaxes it is in, its severity and its message(s). */
export function official(rule) {
  const src = sourceOf(rule.source);
  const syntaxes = [];
  const messages = new Set();
  const flags = new Set();
  const english = new Map();
  for (const set of src.sets) {
    const checks = officialChecks(set).get(rule.id);
    if (!checks) continue;
    syntaxes.push(set.endsWith("-cii") ? "CII" : "UBL");
    for (const c of checks) { messages.add(c.text); flags.add(c.flag); if (c.en && !english.has(c.text)) english.set(c.text, c.en); }
  }
  // The most severe flag the rule carries anywhere.
  const flag = ["fatal", "error", "warning", "information"].find((f) => flags.has(f)) || [...flags][0];
  return { syntaxes, messages: [...messages], english, flag: flag === "error" ? "fatal" : flag };
}

// An XML snippet as one block per line, so it wraps on a phone instead of hiding
// most of each line behind a sideways swipe (polish, 2026-11-27: 390 such
// swipes on these pages at 390 px). Each line keeps its leading spaces as text
// and gets a hanging indent of its own depth plus two, so a wrapped line still
// reads as part of its element; <wbr> before each tag that does not start the
// line lets a long line break between "26.60" and "</cbc:TaxAmount>" rather
// than mid-name. No newline characters between the blocks: a block boundary is
// the line break, and the copied text (innerText) is the snippet exactly.
// Desktop is unchanged: white-space stays `pre` above 700 px.
export const xmlLines = (x) => String(x).split("\n").map((line) => {
  const depth = line.length - line.trimStart().length;
  return `<span class="ln" style="--i:${depth}">${esc(line).replace(/(\S)(&lt;)/g, "$1<wbr>$2")}</span>`;
}).join("");

const STYLE = `:root{color-scheme:light;font-family:system-ui,sans-serif;color:#15202b;background:#eef2f6}body{margin:0}main{max-width:860px;margin:auto;padding:1.5rem 16px}a{color:#0b5f8a;overflow-wrap:anywhere}.eyebrow{font-weight:700;letter-spacing:.04em;color:#0b5f8a;font-size:.85rem;margin:0}h1{font-size:clamp(1.6rem,5vw,2.3rem);line-height:1.12;margin:.3rem 0 .6rem}section{background:#fff;border:1px solid #d3dbe4;border-radius:14px;padding:1rem 1.2rem;margin:1rem 0}h2{margin:.2rem 0 .6rem;font-size:1.2rem}blockquote{margin:.4rem 0;padding:.5rem .8rem;border-left:4px solid #0b5f8a;background:#f5f8fb}dl{display:grid;grid-template-columns:max-content 1fr;gap:.3rem 1rem;margin:.6rem 0 0}dt{font-weight:600}dd{margin:0}pre{background:#15202b;color:#f1f5f9;padding:.8rem;border-radius:10px;overflow-x:auto;font-size:.85rem}pre .ln{display:block;padding-left:calc((var(--i) + 2) * 1ch);text-indent:calc((var(--i) + 2) * -1ch)}@media (max-width:700px){pre{white-space:pre-wrap;overflow-wrap:anywhere}}.note,footer{color:#3d4f5f;font-size:.88rem}.cta{background:#fffaf0;border-color:#e2c48a}.button{display:inline-block;background:#0b5f8a;color:#fff;padding:.5rem .9rem;border-radius:8px;text-decoration:none;font-weight:600}.state{display:inline-block;font-size:.78rem;font-weight:700;background:#fde7b0;color:#5b3d00;border-radius:999px;padding:.1rem .6rem}nav.langs a{margin-right:.8rem}ul.rules{columns:2 260px;padding-left:1.1rem}ul.rules li{margin:.2rem 0;break-inside:avoid}`;

const head = ({ lang, title, desc, path, alternates, ld }) => `<!doctype html>
<html lang="${lang}"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${ORIGIN}${served(path)}">
${alternates.map(([l, p]) => `<link rel="alternate" hreflang="${l}" href="${ORIGIN}${served(p)}">`).join("\n")}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<style>${STYLE}</style>
</head><body><main>`;

const faqLd = (pairs) => ({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: pairs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });

const ctas = (t, up, src) => `<section>
<h2>${esc(t.check)}</h2>
<p>${esc(src?.checker && t.checkTextFr ? t.checkTextFr : t.checkText)}</p>
<p><a class="button" href="${up}index.html${src?.checker || ""}">${esc(t.checkLink)}</a></p>
</section>
<section class="cta">
<p><span class="state">${esc(t.paidState)}</span></p>
<h2>${esc(t.paid)}</h2>
<p>${esc(t.paidText)} <a href="https://example.invalid/industries/eu-e-invoicing/">${esc(t.paidLink)}</a></p>
</section>`;

const footer = (t) => `<footer>
<p>${t.disclaimer}</p>
<p>${esc(t.licence)}</p>
</footer>
</main></body></html>
`;

const clip = (s, n = 160) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…`);

const titleFor = (rule, t) => {
  const full = `${rule.id}: ${rule[t.htmlLang].title}`;
  if ([...full].length <= 70) return full;
  // Too long for a search result: cut the explanation at a word, never swap it for a generic
  // "<id>: XRechnung explained", which named nothing a searcher typed (94 pages did, to 2026-11-28).
  const words = [...full].slice(0, 69).join("").replace(/[\s,;:–-]+\S*$/, "");
  // A dangling short lower-case word ("der", "the", "geen", "ohne") says less than the cut itself.
  let cut = words.replace(/[\s,;:(–-]+$/, "");
  for (let i = 0; i < 2 && /\s\p{Ll}{1,4}$/u.test(cut); i++) cut = cut.replace(/[\s,;:(–-]+\p{Ll}{1,4}$/u, "");
  return `${cut}…`;
};

export function renderRule(rule, lang) {
  const t = T[lang];
  const c = rule[lang];
  const src = sourceOf(rule.source);
  const off = official(rule);
  const path = `${lang}/${slugOf(rule.id)}.html`;
  const langs = langsOf(rule);
  const alternates = [...langs.map((l) => [l, `${l}/${slugOf(rule.id)}.html`]), ["x-default", `en/${slugOf(rule.id)}.html`]];
  const fixText = c.fix.join(" ");
  const ld = faqLd([[t.meaningQ(rule.id), c.meaning], [t.fixQ(rule.id), fixText]]);
  const desc = clip(`${rule.id}: ${c.meaning}`);
  const snippets = [["UBL", rule.ubl], ["CII", rule.cii]].filter(([, x]) => x);
  return `${head({ lang: t.htmlLang, title: titleFor(rule, t), desc, path, alternates, ld })}
<header>
<p class="eyebrow">${esc(t.eyebrow)} · ${esc(src.label)}</p>
<h1>${esc(rule.id)}: ${esc(c.title)}</h1>
<nav class="langs" aria-label="${esc(t.others)}">${langs.filter((l) => l !== lang).map((l) => `<a href="../${l}/${slugOf(rule.id)}.html" hreflang="${l}" lang="${l}">${LANG_NAME[l]}</a>`).join("")}<a href="index.html">${esc(t.back)}</a></nav>
</header>
<section>
<h2>${esc(t.official)}</h2>
${off.messages.map((m) => `<blockquote lang="${src.messageLang || (rule.source === "xrechnung" ? "de" : "en")}">${esc(m)}</blockquote>${lang === "en" && off.english.get(m) ? `\n<p class="note">${esc(t.translation)}: ${esc(off.english.get(m))}</p>` : ""}`).join("\n")}
<dl>
<dt>${esc(t.severity)}</dt><dd>${esc(t.sev[off.flag] || off.flag)}</dd>
<dt>${esc(t.syntaxes)}</dt><dd>${off.syntaxes.join(", ")}</dd>
${rule.terms?.length ? `<dt>${esc(t.terms)}</dt><dd>${esc(rule.terms.join(", "))}</dd>` : ""}
</dl>
</section>
<section>
<h2>${esc(t.meaningQ(rule.id))}</h2>
<p>${esc(c.meaning)}</p>
<h2>${esc(t.causes)}</h2>
<ul>
${c.causes.map((x) => `<li>${esc(x)}</li>`).join("\n")}
</ul>
</section>
<section>
<h2>${esc(t.fixQ(rule.id))}</h2>
<ol>
${c.fix.map((x) => `<li>${esc(x)}</li>`).join("\n")}
</ol>
<h2>${esc(t.snippet)}</h2>
${snippets.map(([syn, x]) => `<p><strong>${syn}</strong></p>\n<pre><code>${xmlLines(x)}</code></pre>`).join("\n")}
<p class="note">${esc(t.snippetNote)}</p>
</section>
${ctas(t, "../../", src)}
<section>
<h2>${esc(t.source)}</h2>
<p>${esc(t.sourceText(src, src.commit))} <a href="${src.url}" rel="noopener">${esc(src.name)} ${esc(src.version)}</a></p>
</section>
${footer(t)}`;
}

export function renderHub(allRules, lang) {
  const t = T[lang];
  const rules = allRules.filter((r) => langsOf(r).includes(lang));
  const path = `${lang}/index.html`;
  const alternates = [...LANGS.map((l) => [l, `${l}/index.html`]), ["x-default", "en/index.html"]];
  const groups = Object.keys(SOURCES).map((s) => {
    const list = rules.filter((r) => r.source === s);
    if (!list.length) return "";
    return `<section>
<h2>${esc(t.groups[s])}</h2>
<p class="note"><a href="${SOURCES[s].url}" rel="noopener">${esc(SOURCES[s].name)} ${esc(SOURCES[s].version)}</a></p>
<ul class="rules">
${list.map((r) => `<li><a href="${slugOf(r.id)}.html"><strong>${esc(r.id)}</strong></a>: ${esc(r[lang].title)}</li>`).join("\n")}
</ul>
</section>`;
  }).filter(Boolean).join("\n");
  return `${head({ lang: t.htmlLang, title: t.hubTitle, desc: t.hubDesc(rules.length), path, alternates, ld: faqLd(t.hubFaq) })}
<header>
<p class="eyebrow">E-invoice Preflight</p>
<h1>${esc(t.hubH1)}</h1>
<p>${esc(t.hubLede(rules.length))}</p>
<nav class="langs" aria-label="${esc(t.others)}">${LANGS.filter((l) => l !== lang).map((l) => `<a href="../${l}/index.html" hreflang="${l}" lang="${l}">${LANG_NAME[l]}</a>`).join("")}</nav>
</header>
${groups}
${ctas(t, "../../")}
<section>
${t.hubFaq.map(([q, a]) => `<h2>${esc(q)}</h2>\n<p>${esc(a)}</p>`).join("\n")}
</section>
${footer(t)}`;
}

/** Every page this build writes: [relative path, html]. */
export function renderAll() {
  const rules = loadRules();
  const out = [];
  for (const lang of LANGS) {
    out.push([`${lang}/index.html`, renderHub(rules, lang)]);
    for (const r of rules) if (langsOf(r).includes(lang)) out.push([`${lang}/${slugOf(r.id)}.html`, renderRule(r, lang)]);
  }
  out.push(["index.html", renderChooser(rules)]);
  return out;
}

/** rules/ itself: a language chooser, so the bare folder URL is not a 404. */
export function renderChooser(rules) {
  const n = rules.length;
  const nIn = (l) => rules.filter((r) => langsOf(r).includes(l)).length;
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>E-invoice errors explained / E-Rechnung Fehler / Erreurs / Fouten</title>
<meta name="description" content="${n} e-invoice validation rules explained in English, German and French, and the EN 16931 and Peppol rules in Dutch.">
<link rel="canonical" href="${ORIGIN}en/">
${LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${ORIGIN}${l}/">`).join("\n")}
<style>${STYLE}</style>
</head><body><main>
<h1>E-invoice validation errors explained</h1>
${LANGS.map((l) => `<section lang="${l}">
<h2><a href="${l}/index.html" hreflang="${l}">${esc(T[l].hubH1)}</a> (${LANG_NAME[l]})</h2>
<p>${esc(T[l].hubLede(nIn(l)))}</p>
</section>`).join("\n")}
<section>
<h2>All rules</h2>
${Object.keys(SOURCES).map((s) => `<p><strong>${esc(T.en.groups[s])}:</strong> ${rules.filter((r) => r.source === s).map((r) => `<a href="en/${slugOf(r.id)}.html">${esc(r.id)}</a>`).join(", ")}</p>`).join("\n")}
</section>
<p>${T.en.disclaimer}</p>
</main></body></html>
`;
}

/** rules/pages.mjs: which rule ids have a page, in which languages, so the checker can link a finding
 * to its explanation (index.html). rules.test.mjs fails when the committed file is not this. */
export function renderPagesModule(rules = loadRules()) {
  const map = Object.fromEntries(rules.map((r) => [r.id, langsOf(r)]));
  // The checker reports a BR-FR finding by its check id ("BR-FR-12_BT-49"); the page is the code's.
  const aliases = {};
  for (const r of rules) {
    const src = sourceOf(r.source);
    if (!src.byCode) continue;
    for (const set of src.sets) for (const c of officialChecks(set).get(r.id) || []) if (c.id !== r.id) aliases[c.id] = r.id;
  }
  const sorted = Object.fromEntries(Object.entries(aliases).sort(([a], [b]) => a.localeCompare(b)));
  return `// Written by rules/build.mjs: the rule ids with an explanation page and their languages.\n// Served at rules/<lang>/<id in lower case>.html. ALIASES maps a check id the checker reports to its page's rule id.\nexport const RULE_PAGES = ${JSON.stringify(map)};\nexport const ALIASES = ${JSON.stringify(sorted)};\nexport const rulePage = (rule, lang = "en") => { const id = Object.hasOwn(ALIASES, rule) ? ALIASES[rule] : rule; return Object.hasOwn(RULE_PAGES, id) ? (RULE_PAGES[id].includes(lang) ? \`rules/\${lang}/\${id.toLowerCase()}.html\` : \`rules/en/\${id.toLowerCase()}.html\`) : null; };\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const lang of LANGS) {
    rmSync(new URL(`${lang}/`, here), { recursive: true, force: true });
    mkdirSync(new URL(`${lang}/`, here), { recursive: true });
  }
  const pages = renderAll();
  for (const [p, html] of pages) writeFileSync(new URL(p, here), html);
  writeFileSync(new URL("pages.mjs", here), renderPagesModule());
  console.log(`wrote ${pages.length} pages`);
}
