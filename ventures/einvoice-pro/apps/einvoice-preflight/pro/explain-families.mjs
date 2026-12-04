// @ts-check
// Plain-language text for whole families of official syntax rules, without a model. Proprietary (see ../LICENSE, part 2).
//
// The CEN EN 16931 artefacts carry about 1,300 syntax-binding rules that each say the same thing
// about a different element: UBL-CR-* ("A UBL invoice should not include the …"), CII-SR-* and
// CII-DT-* ("… should not be present", "… shall not be used"), UBL-SR-* and CII-SR-* ("… shall
// occur maximum once"), UBL-DT-* (attributes), and BR-DEC-* ("The allowed maximum number of
// decimals for the … (BT-n) is 2"). Writing a rule page for each would be 1,300 near-copies, so
// one text per family is filled with the element or business term the official message names.
//
// Nothing is invented: the only value put into the text is the name read out of the checker's own
// message, and only when it is a plain element, attribute or term name. A message that matches no
// family returns null, so the caller falls through to the model or to the checker's text.

/** @typedef {import("./explain-catalog.mjs").Lang} Lang */
/** @typedef {{ rule: string, message: string, fix?: string, path?: string, severity?: string }} Finding */

/** Rule-id prefixes this module may explain (other ids never reach the patterns). */
const FAMILY_RULE = /^(UBL-CR|UBL-SR|UBL-DT|CII-SR|CII-DT|BR-DEC)-\d+$/;

/** A name we are willing to quote back: letters, digits, spaces, at signs, slashes, hyphens, brackets; short. */
const SAFE_NAME = /^[@A-Za-z][A-Za-z0-9 @()/\-]{0,119}$/;

/** Severities that do not reject the invoice on their own (report.mjs's NON_BLOCKING). */
const NON_BLOCKING = new Set(["note", "warning", "information"]);

/**
 * @typedef {"absent" | "once" | "exactlyOnce" | "decimals" | "amountDecimals"} Family
 * @type {Array<{ family: Family, re: RegExp }>}
 */
const PATTERNS = [
  { family: "decimals", re: /^The allowed maximum number of decimals for the (.+?) \((BT-\d+)\) is 2\.?$/ },
  { family: "amountDecimals", re: /^Amounts shall be decimal up to two fraction digits\.?$/ },
  { family: "absent", re: /^A UBL (?:invoice|credit note) (?:should|shall) not include the (.+?)\.?$/ },
  { family: "absent", re: /^(.+?)\s*(?:should not be present|should not be used|shall not be used)\.?$/ },
  { family: "exactlyOnce", re: /^(.+?) must exist exactly once\.?$/ },
  { family: "once", re: /^(.+?) (?:shall|should) (?:occur|exist) (?:maximum once|at most once)(?: in [A-Za-z]+)?\.?$/ },
  { family: "once", re: /^Only one (.+?) (?:shall|should) be present\.?$/ },
  { family: "once", re: /^Only one (.+?) (?:element )?is allowed on an invoice\.?$/ },
];

/**
 * Which family a finding belongs to and the name its message gives, or null.
 * @param {Finding} finding
 * @returns {{ family: Family, name: string, term: string } | null}
 */
export function familyOf(finding) {
  if (!FAMILY_RULE.test(String(finding.rule ?? ""))) return null;
  // The official text starts with its own id in brackets, then a dash: "[UBL-SR-12]-Seller …".
  const body = String(finding.message ?? "").trim().replace(/^\[[^\]]*\]\s*-?\s*/, "");
  for (const { family, re } of PATTERNS) {
    const m = re.exec(body);
    if (!m) continue;
    const name = (m[1] ?? "").replace(/\s+/g, " ").trim();
    const term = m[2] ?? "";
    if (family !== "amountDecimals" && !SAFE_NAME.test(name)) return null;
    return { family, name, term };
  }
  return null;
}

/** @type {Record<Lang, (n: string) => string>} */
const Q = {
  en: (n) => `‘${n}’`,
  de: (n) => `„${n}“`,
  fr: (n) => `« ${n} »`,
  nl: (n) => `‘${n}’`,
  pl: (n) => `„${n}”`,
};

/**
 * Title and action per family and language. `b` is true when the finding's severity rejects the
 * invoice (fatal, error or unknown), false for a warning.
 * @type {Record<Family, Partial<Record<Lang, (name: string, term: string, b: boolean) => [string, string]>>>}
 */
const TEXT = {
  absent: {
    en: (n, _t, b) => [
      b
        ? `${Q.en(n)} is not allowed in this invoice, and this rule rejects the file while it is there.`
        : `${Q.en(n)} is not part of the EN 16931 invoice, so a receiver may ignore what it says.`,
      b
        ? "Switch the element off in the invoicing software's export (often a setting for extended or national data), or move its content into a field EN 16931 has, such as a note."
        : "This warning does not reject the invoice on its own. If the information matters to the buyer, move it into a field EN 16931 has, such as a note; otherwise switch the element off in the export.",
    ],
    de: (n, _t, b) => [
      b
        ? `${Q.de(n)} ist in dieser Rechnung nicht erlaubt; solange es enthalten ist, weist diese Regel die Datei ab.`
        : `${Q.de(n)} gehört nicht zum Rechnungsmodell der EN 16931; der Empfänger kann den Inhalt ignorieren.`,
      b
        ? "Schalten Sie das Element im Export der Rechnungssoftware ab (oft eine Einstellung für erweiterte oder nationale Angaben) oder übernehmen Sie den Inhalt in ein Feld der EN 16931, etwa eine Bemerkung."
        : "Diese Warnung allein führt nicht zur Ablehnung. Ist die Angabe für den Käufer wichtig, übernehmen Sie sie in ein Feld der EN 16931, etwa eine Bemerkung; sonst schalten Sie das Element im Export ab.",
    ],
    fr: (n, _t, b) => [
      b
        ? `${Q.fr(n)} n'est pas autorisé dans cette facture : tant qu'il y figure, cette règle rejette le fichier.`
        : `${Q.fr(n)} ne fait pas partie du modèle de facture EN 16931 : le destinataire peut ignorer ce qu'il contient.`,
      b
        ? "Désactivez cet élément dans l'export du logiciel de facturation (souvent un réglage pour les données étendues ou nationales), ou reportez son contenu dans un champ prévu par l'EN 16931, par exemple une note."
        : "Cet avertissement ne rejette pas la facture à lui seul. Si l'information compte pour l'acheteur, reportez-la dans un champ prévu par l'EN 16931, par exemple une note ; sinon, désactivez l'élément dans l'export.",
    ],
    nl: (n, _t, b) => [
      b
        ? `${Q.nl(n)} is niet toegestaan in deze factuur; zolang het erin staat, weigert deze regel het bestand.`
        : `${Q.nl(n)} hoort niet bij het factuurmodel van EN 16931; de ontvanger kan de inhoud negeren.`,
      b
        ? "Zet het element uit in de export van het facturatiepakket (vaak een instelling voor uitgebreide of nationale gegevens), of zet de inhoud in een veld dat EN 16931 wel kent, bijvoorbeeld een opmerking."
        : "Deze waarschuwing alleen leidt niet tot weigering. Is de informatie belangrijk voor de koper, zet ze dan in een veld dat EN 16931 wel kent, bijvoorbeeld een opmerking; zet het element anders uit in de export.",
    ],
  },
  once: {
    en: (n, _t, b) => [
      `${Q.en(n)} appears more than once where the rules allow it only once${b ? "; this rejects the invoice" : ""}.`,
      `Keep one occurrence. If the copies carry different information, join it into the one allowed (for texts, one combined text) or move the rest to a field that may repeat.${b ? "" : " This warning does not reject the invoice on its own."}`,
    ],
    de: (n, _t, b) => [
      `${Q.de(n)} kommt mehrfach vor, erlaubt ist es hier nur einmal${b ? "; das führt zur Ablehnung der Rechnung" : ""}.`,
      `Behalten Sie ein Vorkommen. Enthalten die Kopien unterschiedliche Angaben, fassen Sie sie im erlaubten zusammen (bei Texten zu einem Text) oder verschieben Sie den Rest in ein Feld, das sich wiederholen darf.${b ? "" : " Diese Warnung allein führt nicht zur Ablehnung."}`,
    ],
    fr: (n, _t, b) => [
      `${Q.fr(n)} apparaît plusieurs fois alors que les règles ne l'autorisent qu'une fois${b ? " ; la facture est rejetée" : ""}.`,
      `Gardez une seule occurrence. Si les copies portent des informations différentes, regroupez-les dans celle autorisée (pour des textes, un seul texte) ou déplacez le reste vers un champ qui peut se répéter.${b ? "" : " Cet avertissement ne rejette pas la facture à lui seul."}`,
    ],
    nl: (n, _t, b) => [
      `${Q.nl(n)} komt meer dan eens voor, terwijl de regels het hier maar één keer toestaan${b ? "; de factuur wordt geweigerd" : ""}.`,
      `Houd één exemplaar over. Bevatten de kopieën verschillende informatie, voeg die dan samen in het toegestane exemplaar (bij teksten tot één tekst) of zet de rest in een veld dat mag herhalen.${b ? "" : " Deze waarschuwing alleen leidt niet tot weigering."}`,
    ],
  },
  exactlyOnce: {
    en: (n) => [
      `${Q.en(n)} must appear exactly once: the file has it missing or repeated.`,
      "Check that the invoicing software writes this element once, in the place the format expects. A file edited by hand or merged from two exports often has it twice or not at all.",
    ],
    de: (n) => [
      `${Q.de(n)} muss genau einmal vorkommen: In der Datei fehlt es oder steht mehrfach.`,
      "Prüfen Sie, dass die Rechnungssoftware dieses Element einmal an der vorgesehenen Stelle schreibt. Eine von Hand bearbeitete oder aus zwei Exporten zusammengesetzte Datei enthält es oft doppelt oder gar nicht.",
    ],
    fr: (n) => [
      `${Q.fr(n)} doit apparaître exactement une fois : dans le fichier, il manque ou il est répété.`,
      "Vérifiez que le logiciel de facturation écrit cet élément une seule fois, à l'endroit prévu par le format. Un fichier retouché à la main ou fusionné à partir de deux exports l'a souvent en double ou pas du tout.",
    ],
    nl: (n) => [
      `${Q.nl(n)} moet precies één keer voorkomen: in het bestand ontbreekt het of staat het er meer dan eens.`,
      "Controleer dat het facturatiepakket dit element één keer schrijft, op de plaats die het formaat verwacht. Een met de hand bewerkt of uit twee exports samengevoegd bestand bevat het vaak dubbel of helemaal niet.",
    ],
  },
  decimals: {
    en: (n, t) => [
      `The ${n} (${t}) has more than two decimals; amounts in an EN 16931 invoice take at most two.`,
      `Round ${t} to two decimals (cents) in the export, then recompute every total that adds it up, so the sums still match. Unit prices may keep more decimals; amounts may not.`,
    ],
    de: (n, t) => [
      `Der Betrag ${Q.de(n)} (${t}) hat mehr als zwei Nachkommastellen; Beträge einer EN-16931-Rechnung haben höchstens zwei.`,
      `Runden Sie ${t} im Export auf zwei Nachkommastellen (Cent) und berechnen Sie danach jede Summe neu, in die der Betrag eingeht, damit die Summen weiter aufgehen. Einzelpreise dürfen mehr Stellen haben, Beträge nicht.`,
    ],
    fr: (n, t) => [
      `Le montant ${Q.fr(n)} (${t}) a plus de deux décimales ; les montants d'une facture EN 16931 en ont au plus deux.`,
      `Arrondissez ${t} à deux décimales (centimes) dans l'export, puis recalculez chaque total qui l'additionne, pour que les sommes restent justes. Les prix unitaires peuvent garder plus de décimales, pas les montants.`,
    ],
    nl: (n, t) => [
      `Het bedrag ${Q.nl(n)} (${t}) heeft meer dan twee decimalen; bedragen in een EN 16931-factuur hebben er hoogstens twee.`,
      `Rond ${t} in de export af op twee decimalen (centen) en herbereken daarna elk totaal waarin het bedrag meetelt, zodat de sommen blijven kloppen. Eenheidsprijzen mogen meer decimalen hebben, bedragen niet.`,
    ],
  },
  amountDecimals: {
    en: () => [
      "An amount in this invoice has more than two decimals; amounts in an EN 16931 invoice take at most two.",
      "Round the amount to two decimals (cents) in the export, then recompute every total that adds it up, so the sums still match. Unit prices may keep more decimals; amounts may not.",
    ],
    de: () => [
      "Ein Betrag in dieser Rechnung hat mehr als zwei Nachkommastellen; Beträge einer EN-16931-Rechnung haben höchstens zwei.",
      "Runden Sie den Betrag im Export auf zwei Nachkommastellen (Cent) und berechnen Sie danach jede Summe neu, in die er eingeht. Einzelpreise dürfen mehr Stellen haben, Beträge nicht.",
    ],
    fr: () => [
      "Un montant de cette facture a plus de deux décimales ; les montants d'une facture EN 16931 en ont au plus deux.",
      "Arrondissez le montant à deux décimales (centimes) dans l'export, puis recalculez chaque total qui l'additionne. Les prix unitaires peuvent garder plus de décimales, pas les montants.",
    ],
    nl: () => [
      "Een bedrag in deze factuur heeft meer dan twee decimalen; bedragen in een EN 16931-factuur hebben er hoogstens twee.",
      "Rond het bedrag in de export af op twee decimalen (centen) en herbereken daarna elk totaal waarin het meetelt. Eenheidsprijzen mogen meer decimalen hebben, bedragen niet.",
    ],
  },
};

/** Says the text is written for the whole family of rules, with the name taken from the checker's message. */
export const FAMILY_NOTICE = {
  en: "General explanation for this kind of rule; the name in it is taken from the checker's message.",
  de: "Allgemeine Erklärung für diese Art von Regel; der Name darin stammt aus der Meldung des Prüfprogramms.",
  fr: "Explication générale pour ce type de règle ; le nom cité provient du message du contrôleur.",
  nl: "Algemene uitleg voor dit soort regel; de naam erin komt uit de melding van het controleprogramma.",
  pl: "Ogólne wyjaśnienie dla tego rodzaju reguły; nazwa w nim pochodzi z komunikatu walidatora. Wyjaśnienie jest na razie dostępne tylko po angielsku.",
};

/**
 * @param {Finding} finding @param {Lang} lang
 * @returns {{ lang: Lang, source: "template", title: string, action: string, notice: string } | null}
 */
export function familyExplanation(finding, lang) {
  const hit = familyOf(finding);
  if (!hit) return null;
  const blocking = !NON_BLOCKING.has(String(finding.severity ?? ""));
  const texts = Object.hasOwn(TEXT, hit.family) ? TEXT[hit.family] : undefined;
  const write = texts && ((Object.hasOwn(texts, lang) ? texts[lang] : undefined) ?? texts.en);
  if (!write) return null;
  const [title, action] = write(hit.name, hit.term, blocking);
  return { lang, source: "template", title, action, notice: FAMILY_NOTICE[lang] };
}
