// Writes xrechnung-fehler.html: every KoSIT XRechnung rule code (BR-DE, BR-DEX, BR-TMP, CVD) with
// KoSIT's German message, a plain-German "what to do" written for this tool, and the measured table
// of xrechnung-fehler-bench.mjs (which code a common mistake gives):
//   node build-xrechnung-fehler-page.mjs
// The rules come from the compiled rule sets the checker runs (plain/xrechnung-ubl.json,
// plain/xrechnung-cii.json), so a KoSIT update that adds a code without a German explanation here
// fails xrechnung-fehler-page.test.mjs, as does a committed page that is not what this writes.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const load = (name) => JSON.parse(readFileSync(new URL(`./plain/${name}.json`, import.meta.url), "utf8"));
const manifest = JSON.parse(readFileSync(new URL("./plain/manifest.json", import.meta.url), "utf8"));
const SETS = [["xrechnung-ubl", "UBL"], ["xrechnung-cii", "CII"]];

/** KoSIT's message without its "[CODE]" head and with the empty value slots KoSIT leaves ("in MUST", "entsprechen: ."). */
export const tidy = (t) => t.replace(/^\[[^\]]+\]\s*/, "").replace(/ in MUST/g, " MUST").replace(/entsprechen: \./, "entsprechen.").trim();

/** What to do, in plain German, for each code. Written for this tool; KoSIT's text stays the reference. */
export const DE = {
  "BR-DE-1": "Zahlungsangaben (BG-16) eintragen: mindestens die Zahlungsart (BT-81), bei Überweisung meist 58 (SEPA-Überweisung) mit Ihrer IBAN.",
  "BR-DE-2": "Einen Ansprechpartner des Verkäufers (BG-6) angeben. XRechnung verlangt dazu Name, Telefon und E-Mail (BR-DE-5, -6, -7).",
  "BR-DE-3": "Den Ort des Verkäufers (BT-37) in die Verkäuferadresse eintragen.",
  "BR-DE-4": "Die Postleitzahl des Verkäufers (BT-38) in die Verkäuferadresse eintragen.",
  "BR-DE-5": "Name oder Abteilung des Ansprechpartners beim Verkäufer (BT-41) eintragen, z. B. „Buchhaltung“.",
  "BR-DE-6": "Eine Telefonnummer des Ansprechpartners (BT-42) eintragen, mit mindestens drei Ziffern (BR-DE-27).",
  "BR-DE-7": "Eine E-Mail-Adresse des Ansprechpartners (BT-43) eintragen (BR-DE-28 prüft die Form).",
  "BR-DE-8": "Den Ort des Käufers (BT-52) in die Käuferadresse eintragen.",
  "BR-DE-9": "Die Postleitzahl des Käufers (BT-53) in die Käuferadresse eintragen.",
  "BR-DE-10": "Steht eine Lieferadresse (BG-15) in der Rechnung, braucht sie einen Ort (BT-77). Sonst die Lieferadresse weglassen.",
  "BR-DE-11": "Steht eine Lieferadresse (BG-15) in der Rechnung, braucht sie eine Postleitzahl (BT-78). Sonst die Lieferadresse weglassen.",
  "BR-DE-14": "In jeder Zeile der Steueraufschlüsselung den Steuersatz (BT-119) angeben, auch 0 bei steuerfreien Umsätzen oder § 13b UStG.",
  "BR-DE-15": "Die Käuferreferenz (BT-10) eintragen: bei Behörden die Leitweg-ID, sonst die Referenz, die Ihr Kunde vorgibt (z. B. Bestell-, Kunden- oder Kostenstellennummer). Fragen Sie im Zweifel den Kunden.",
  "BR-DE-16": "Bei Umsätzen mit Steuer (Kategorien S, Z, E, AE, K, G, L, M) die USt-IdNr. (BT-31) oder die Steuernummer (BT-32) des Verkäufers angeben, oder einen Fiskalvertreter (BG-11).",
  "BR-DE-17": "Nur die Rechnungsarten verwenden, die XRechnung vorsieht: 326, 380, 381, 384, 389, 875, 876, 877. Eine Warnung, kein Ablehnungsgrund nach den Regeln; manche Empfänger lehnen trotzdem ab.",
  "BR-DE-18": "Skonto in den Zahlungsbedingungen (BT-20) genau so schreiben: #SKONTO#TAGE=10#PROZENT=2.00# (Großbuchstaben, Punkt und zwei Nachkommastellen, keine Leerzeichen), jede Angabe mit einem Zeilenumbruch abschließen.",
  "BR-DE-19": "Bei Zahlungsart 58 (SEPA-Überweisung) eine gültige IBAN (BT-84) angeben; meist ist eine Ziffer vertauscht oder die IBAN mit Leerzeichen oder unvollständig übernommen.",
  "BR-DE-20": "Bei Zahlungsart 59 (SEPA-Lastschrift) die IBAN des belasteten Kontos (BT-91) gültig angeben.",
  "BR-DE-21": "Die Spezifikationskennung (BT-24) auf die aktuelle XRechnung-Version setzen: urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0. Ältere Kennungen wie xrechnung_2.3 sind veraltet.",
  "BR-DE-22": "Jedem eingebetteten Anhang einen eigenen Dateinamen geben (z. B. stundenzettel-1.pdf, stundenzettel-2.pdf).",
  "BR-DE-23-a": "Bei Zahlungsart 30 oder 58 (Überweisung) die Bankverbindung des Zahlungsempfängers (BG-17, IBAN in BT-84) angeben.",
  "BR-DE-23-b": "Bei Überweisung (30, 58) keine Karten- (BG-18) oder Lastschriftangaben (BG-19) mitschicken.",
  "BR-DE-24-a": "Bei Kartenzahlung (48, 54, 55) genau einmal die Kartenangaben (BG-18) angeben, mindestens die letzten Ziffern der Kartennummer (BT-87).",
  "BR-DE-24-b": "Bei Kartenzahlung (48, 54, 55) keine Überweisungs- (BG-17) oder Lastschriftangaben (BG-19) mitschicken.",
  "BR-DE-25-a": "Bei Lastschrift (59) genau einmal die Lastschriftangaben (BG-19) angeben: Mandatsreferenz, Gläubiger-ID, belastetes Konto.",
  "BR-DE-25-b": "Bei Lastschrift (59) keine Überweisungs- (BG-17) oder Kartenangaben (BG-18) mitschicken.",
  "BR-DE-26": "Eine korrigierte Rechnung (384) soll die Rechnung nennen, die sie korrigiert: Nummer (BT-25) und am besten Datum (BT-26) der ursprünglichen Rechnung.",
  "BR-DE-27": "Die Telefonnummer (BT-42) muss mindestens drei Ziffern haben; Platzhalter wie „k. A.“ oder „-“ ersetzen.",
  "BR-DE-28": "Die E-Mail-Adresse (BT-43) braucht genau ein @ ohne Leerzeichen daneben; Schreibweisen wie „name(at)firma.de“ ersetzen.",
  "BR-DE-30": "Bei Lastschrift (BG-19) die Gläubiger-Identifikationsnummer (BT-90) angeben.",
  "BR-DE-31": "Bei Lastschrift (BG-19) die IBAN des belasteten Kontos (BT-91) angeben.",
  "BR-DE-TMP-32": "Ein Liefer- oder Leistungsdatum (BT-72) oder einen Leistungszeitraum (BG-14) angeben, oder einen Zeitraum in jeder Position (BG-26). Nur ein Hinweis; § 14 Abs. 4 UStG verlangt die Angabe aber auf der Rechnung.",
  "BR-DE-CVD-01": "Gilt nur für Rechnungen mit der Kennung für das Saubere-Fahrzeuge-Beschaffungs-Gesetz (BT-24 endet auf xrechnung:cvd_0.9): die Vertragsnummer (BT-12) angeben.",
  "BR-DE-CVD-02": "Nur bei der CVD-Kennung: die Vergabe- oder Losnummer (BT-17) angeben.",
  "BR-DE-CVD-03": "Nur bei der CVD-Kennung: mindestens eine Position mit Klassifikation „CVD“ (BT-158) und dem Merkmal „cva“ (BT-160) angeben.",
  "BR-DE-CVD-04": "Nur bei der CVD-Kennung: als Fahrzeugklasse M1, M2, M3, N1, N2 oder N3 angeben.",
  "BR-DE-CVD-05": "Nur bei der CVD-Kennung: das Merkmal „cva“ hat den Wert clean, zero-emission oder other.",
  "BR-DE-CVD-06-a": "Nur bei der CVD-Kennung: eine Position mit Klassifikation „CVD“ braucht genau ein Merkmal „cva“.",
  "BR-DE-CVD-06-b": "Nur bei der CVD-Kennung: eine Position mit dem Merkmal „cva“ braucht genau eine Klassifikation „CVD“.",
  "BR-TMP-CVD-01": "Nur bei der CVD-Kennung: das Schema der Artikelklassifikation (BT-158) aus der Liste UNTDID 7143 wählen (für Fahrzeuge „CVD“).",
  "BR-DEX-01": "Nur in der XRechnung-Extension: Anhänge nur als PDF, PNG, JPEG, CSV, XLSX, ODS oder XML einbetten.",
  "BR-DEX-02": "Nur in der Extension: der Nettobetrag einer Position (BT-131) soll die Summe ihrer Unterpositionen sein.",
  "BR-DEX-03": "Nur in der Extension: jede Unterposition braucht genau eine Steuerangabe (BG-DEX-06).",
  "BR-DEX-04": "Nur in der Extension: Kennungen von Parteien (z. B. GLN) mit einem Schema aus der ISO-6523-ICD-Liste angeben (z. B. 0088 für GLN).",
  "BR-DEX-05": "Nur in der Extension: das Schema der Registerkennung einer Partei (z. B. BT-30, Handelsregister) aus der ISO-6523-ICD-Liste wählen.",
  "BR-DEX-06": "Nur in der Extension: das Schema der Artikelkennung (BT-157, z. B. GTIN mit 0160) aus der ISO-6523-ICD-Liste wählen.",
  "BR-DEX-07": "Nur in der Extension: das Schema der elektronischen Adresse (BT-34, BT-49) aus der EAS-Codeliste wählen, z. B. EM für E-Mail oder 0204 für die Leitweg-ID.",
  "BR-DEX-08": "Nur in der Extension: das Schema der Lieferort-Kennung (BT-71) aus der ISO-6523-ICD-Liste wählen.",
  "BR-DEX-09": "Nur in der Extension: der Zahlbetrag (BT-115) ist Bruttobetrag minus Anzahlungen plus Rundung plus die Zahlungen Dritter (BT-DEX-002). Beträge nachrechnen.",
  "BR-DEX-10": "Nur in der Extension: jede Zahlung Dritter (BG-DEX-09) braucht eine Art (BT-DEX-001).",
  "BR-DEX-11": "Nur in der Extension: jede Zahlung Dritter braucht einen Betrag (BT-DEX-002).",
  "BR-DEX-12": "Nur in der Extension: jede Zahlung Dritter braucht eine Beschreibung (BT-DEX-003).",
  "BR-DEX-13": "Nur in der Extension: den Betrag einer Zahlung Dritter mit höchstens zwei Nachkommastellen angeben.",
  "BR-DEX-14": "Nur in der Extension: der Betrag einer Zahlung Dritter steht in der Rechnungswährung (BT-5).",
  "BR-DEX-15": "Die CII-Datei sieht nach Unterpositionen aus, die XRechnung in CII nicht kennt: Positionen flach anlegen oder UBL mit der Extension verwenden.",
  "BR-TMP-2": "Den Ort eines externen Dokuments (BT-124) als vollständige URL mit https:// angeben.",
  "BR-TMP-3": "In CII Basismenge (BT-149) und Einheit (BT-150) bei Brutto- und Nettopreis gleich angeben.",
  "BR-TMP-4": "In CII je zusätzlichem Beleg (BG-24) nur eine Beschreibung (BT-123) angeben.",
  "BR-TMP-5": "In CII je zusätzlichem Beleg (BG-24) nur einen eingebetteten Anhang (BT-125) angeben.",
  "BR-TMP-6": "Datumsangaben in UBL als JJJJ-MM-TT schreiben, also 2026-10-15 statt 15.10.2026.",
  "BR-TMP-7": "Datumsangaben in CII mit format=\"102\" als JJJJMMTT schreiben, also 20261015.",
};

/** The rule's own German page under rules/de/, when there is one (every BR-DE, CVD and BR-TMP code, and BR-DEX-01, -09 and -15). */
export const rulePage = (code) => {
  const href = `rules/de/${code.toLowerCase()}.html`;
  return existsSync(new URL(`./${href}`, import.meta.url)) ? href : null;
};

const SEVERITY = { fatal: "Fehler", warning: "Warnung", information: "Hinweis" };

export function collect() {
  const rows = new Map();
  for (const [name, syntax] of SETS) {
    for (const p of load(name).patterns) for (const r of p.rules) for (const c of r.checks) {
      if (!rows.has(c.id)) rows.set(c.id, { code: c.id, flag: c.flag, texts: new Map() });
      const row = rows.get(c.id);
      const t = tidy(c.text);
      if (!row.texts.has(t)) row.texts.set(t, new Set());
      row.texts.get(t).add(syntax);
    }
  }
  const num = (code) => code.replace(/\d+/g, (d) => d.padStart(4, "0"));
  return [...rows.values()].sort((a, b) => num(a.code).localeCompare(num(b.code)));
}

export const family = (code) =>
  /CVD/.test(code) ? "cvd"
  : /^BR-DEX/.test(code) ? "dex"
  : /^BR-TMP|^BR-DE-TMP/.test(code) ? "tmp"
  : /^BR-DE-(1|19|20|23|24|25|30|31)(-|$)/.test(code) ? "pay"
  : /^BR-DE-(17|18|21|22|26|27|28)(-|$)/.test(code) ? "form"
  : "core";

const GROUPS = [
  ["core", "Pflichtangaben: Adressen, Ansprechpartner, Käuferreferenz, Steuer", "Die häufigsten Ablehnungen. Jede dieser Angaben ist in XRechnung Pflicht, auch wo die europäische Norm EN 16931 sie freistellt."],
  ["pay", "Zahlungsangaben (BG-16 bis BG-19)", "Welche Zahlungsart (BT-81) welche Angaben verlangt: Überweisung 30 oder 58, Karte 48, 54 oder 55, Lastschrift 59."],
  ["form", "Codes und Schreibweisen", "Rechnungsart, Skonto, Version, Telefon, E-Mail, Anhänge. Viele davon sind nur Warnungen."],
  ["tmp", "Technische Regeln (BR-TMP)", "Datumsformate, URLs und CII-Besonderheiten, die KoSIT zusätzlich prüft."],
  ["dex", "XRechnung-Extension (BR-DEX)", "Gelten nur, wenn BT-24 die Extension nennt (…#conformant#urn:xeinkauf.de:kosit:extension:xrechnung_3.0): Unterpositionen, Zahlungen Dritter, weitere Anhangsformate."],
  ["cvd", "Saubere Fahrzeuge (CVD)", "Gelten nur für Rechnungen mit der Kennung nach dem Saubere-Fahrzeuge-Beschaffungs-Gesetz (BT-24 endet auf xrechnung:cvd_0.9)."],
];

/**
 * Measured by xrechnung-fehler-bench.mjs on 2026-11-29 (XRechnung 3.0 UBL, official = EN 16931 + KoSIT
 * Schematron as the checker runs them). xrechnung-fehler-page.test.mjs re-runs the bench and fails
 * when a result moves; [label, official codes, built-in codes].
 */
export const MEASURED = [
  ["Beispielrechnung, richtig", "keine", "keine"],
  ["Käuferreferenz (BT-10, bei Behörden die Leitweg-ID) fehlt", "BR-DE-15", "XR-001"],
  ["Ansprechpartner des Verkäufers fehlt ganz", "BR-DE-2", "XR-004"],
  ["Telefonnummer des Ansprechpartners fehlt", "BR-DE-6, BR-DE-27 (warning)", "XR-004"],
  ["Telefonnummer „k. A.“ statt einer Nummer", "BR-DE-27 (warning)", "keine"],
  ["E-Mail des Ansprechpartners fehlt", "BR-DE-7, BR-DE-28 (warning)", "XR-004"],
  ["E-Mail ohne @ („billing(at)muster.example“)", "BR-DE-28 (warning)", "XR-004"],
  ["Postleitzahl des Verkäufers fehlt", "BR-DE-4", "XR-005"],
  ["Postleitzahl des Käufers fehlt", "BR-DE-9", "XR-006"],
  ["keine Zahlungsangaben (PaymentMeans fehlt)", "BR-DE-1", "XR-003"],
  ["SEPA-Überweisung (58) ohne Bankverbindung", "BR-61, BR-DE-23-a, BR-DE-19 (warning)", "INV-045"],
  ["SEPA-Überweisung (58) mit falscher IBAN-Prüfziffer", "BR-DE-19 (warning)", "INV-025"],
  ["keine USt-IdNr. und keine Steuernummer des Verkäufers", "BR-CO-26, BR-DE-16, BR-S-02", "XR-009"],
  ["alte Kennung XRechnung 2.3 in BT-24", "BR-DE-21 (warning)", "XR-008"],
  ["Skonto ohne zwei Nachkommastellen (#SKONTO#TAGE=10#PROZENT=2#)", "BR-DE-18", "keine"],
  ["kein Liefer- oder Leistungsdatum, kein Zeitraum", "BR-DE-TMP-32 (information)", "XR-014 (warning)"],
  ["Rechnungsart 383 (Belastungsanzeige)", "BR-DE-17 (warning)", "INV-033, XR-007"],
  ["korrigierte Rechnung (384) ohne Bezug auf die alte", "BR-DE-26 (warning)", "keine"],
  ["zwei Anhänge mit demselben Dateinamen", "BR-DE-22", "INV-073"],
  ["Rechnungsdatum deutsch geschrieben (15.10.2026)", "BR-TMP-6 (warning)", "INV-003"],
];

/** "BR-DE-6, BR-DE-27 (warning)" as page text: blocking codes linked to their row, warnings named as such. */
function officialCell(s) {
  if (s === "keine") return "besteht";
  return s.split(", ").map((part) => {
    const [, code, sev] = part.match(/^([\w-]+)(?: \((\w+)\))?$/);
    const label = sev ? ` <em>${Object.hasOwn(SEVERITY, sev) ? SEVERITY[sev] : sev}</em>` : " <strong>Ablehnung</strong>";
    return /^BR-(DE|DEX|TMP)/.test(code) ? `<a href="#r-${code}">${code}</a>${label}` : `${esc(code)}${label}`;
  }).join(", ");
}

const counts = () => {
  const cases = MEASURED.slice(1);
  const rejected = cases.filter(([, o]) => o.split(", ").some((p) => !/\(/.test(p))).length;
  const info = cases.filter(([, o]) => /information/.test(o)).length;
  return { total: cases.length, rejected, warned: cases.length - rejected - info, info };
};

const FAQ = () => {
  const c = counts();
  return [
    ["Was ist ein BR-DE-Fehler?", "BR-DE-Regeln sind die deutschen Zusatzregeln der XRechnung, die die KoSIT (Koordinierungsstelle für IT-Standards) zusätzlich zur europäischen Norm EN 16931 veröffentlicht. Der KoSIT-Validator und die Rechnungseingangsplattformen von Bund und Ländern melden einen Verstoß mit dem Code, etwa BR-DE-15, und dem deutschen Text der KoSIT."],
    ["Was bedeutet BR-DE-15?", "Die Käuferreferenz (BT-10) fehlt. Bei Rechnungen an Behörden ist das die Leitweg-ID, die Ihnen der Auftraggeber nennt; bei Rechnungen an Unternehmen die Referenz, die Ihr Kunde vorgibt, etwa eine Bestell- oder Kostenstellennummer. In UBL steht sie in cbc:BuyerReference, in CII in ram:BuyerReference."],
    ["Wird eine Rechnung mit einer Warnung abgelehnt?", `Nach den Regeln nicht: Der KoSIT-Validator lässt eine Datei durch, deren einzige Befunde Warnungen sind. In unserer Messung waren ${c.warned} von ${c.total} typischen Fehlern nur Warnungen, darunter eine ungültige IBAN, eine Telefonnummer „k. A.“ und die veraltete Kennung XRechnung 2.3. Ob ein Empfänger solche Rechnungen trotzdem zurückweist, entscheidet er selbst.`],
    ["Wie prüfe ich eine XRechnung, bevor ich sie verschicke?", "Mit dem Prüfer dieses Werkzeugs: Datei (UBL, CII oder ZUGFeRD-PDF) hineinziehen, Profil XRechnung wählen und „offizielle Schematron-Regeln“ ankreuzen. Die Prüfung läuft in Ihrem Browser, die Datei wird nicht hochgeladen, und jeder Befund nennt den BR-DE-Code wie der KoSIT-Validator."],
  ];
};

export function renderPage() {
  const rows = collect();
  const src = manifest.sets["xrechnung-ubl"];
  const commit = (src.commit || "").slice(0, 7);
  const c = counts();
  const faq = FAQ();
  const schema = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  const body = GROUPS.map(([key, title, lede]) => {
    const list = rows.filter((r) => family(r.code) === key);
    if (!list.length) return "";
    return `<section>
<h2>${esc(title)}</h2>
<p class="note">${esc(lede)}</p>
<div class="table-wrap"><table class="stack">
<thead><tr><th scope="col">Code</th><th scope="col">Was zu tun ist</th><th scope="col">Text der KoSIT</th></tr></thead>
<tbody>
${list.map((r) => `<tr id="r-${r.code}"><td><strong>${rulePage(r.code) ? `<a href="${rulePage(r.code)}">${esc(r.code)}</a>` : esc(r.code)}</strong><br><span class="sev sev-${r.flag}">${Object.hasOwn(SEVERITY, r.flag) ? SEVERITY[r.flag] : r.flag}</span></td><td>${esc(Object.hasOwn(DE, r.code) ? DE[r.code] : "")}</td><td class="kosit">${[...r.texts].map(([t, syn]) => `${esc(t)}${r.texts.size > 1 ? ` <span class="syn">(${[...syn].join(", ")})</span>` : ""}`).join("<br>")}</td></tr>`).join("\n")}
</tbody></table></div>
</section>`;
  }).join("\n");
  const measured = MEASURED.map(([label, off, built]) => `<tr><td>${esc(label)}</td><td>${officialCell(off)}</td><td>${built === "keine" ? "nichts" : esc(built)}</td></tr>`).join("\n");
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%3E%3Crect%20width='32'%20height='32'%20rx='7'%20fill='%237e551b'/%3E%3Ctext%20x='16'%20y='23'%20font-size='20'%20font-family='system-ui,sans-serif'%20font-weight='700'%20text-anchor='middle'%20fill='%23fff'%3EE%3C/text%3E%3C/svg%3E">
<title>XRechnung-Fehler: welcher Fehler welchen BR-DE-Code auslöst</title>
<meta name="description" content="${c.total} typische XRechnung-Fehler gemessen: welcher BR-DE-Code kommt, ob die Datei abgelehnt oder nur gewarnt wird, dazu alle ${rows.length} KoSIT-Regeln.">
<meta name="robots" content="index, follow">
<link rel="canonical" href="https://example.invalid/einvoice-preflight/xrechnung-fehler.html">
<meta property="og:type" content="article">
<meta property="og:title" content="XRechnung-Fehler: welcher Fehler welchen BR-DE-Code auslöst">
<meta property="og:description" content="Gemessen: welcher typische Fehler in einer XRechnung welchen BR-DE-Code auslöst, und ob er zur Ablehnung führt.">
<meta property="og:locale" content="de_DE">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
<style>:root{color-scheme:light;font-family:system-ui,sans-serif;color:#15202b;background:#eef2f6}body{max-width:1000px;margin:auto;padding:1.5rem 16px}a{color:#0b5f8a;overflow-wrap:anywhere}.eyebrow{font-weight:700;letter-spacing:.04em;color:#0b5f8a;font-size:.85rem}header{margin:1rem 0}h1{font-size:clamp(1.7rem,5vw,2.6rem);line-height:1.05;margin:.3rem 0;max-width:26ch}.lede{font-size:1.05rem;max-width:66ch;color:#3d4f5f}section{background:#fff;border:1px solid #d3dbe4;border-radius:14px;padding:1.1rem 1.3rem;box-shadow:0 8px 24px #15202b10;margin:1rem 0}h2{margin-top:0}.table-wrap{overflow-x:auto}table{width:100%;min-width:700px;border-collapse:collapse;margin:.6rem 0;font-size:.9rem}th,td{text-align:left;padding:7px 9px;border-bottom:1px solid #d3dbe4;vertical-align:top}td:first-child{white-space:nowrap}@media(max-width:600px){table.stack{min-width:0}table.stack td:first-child{white-space:normal}}th{font-size:.78rem;text-transform:uppercase;letter-spacing:.04em;color:#3d4f5f}td.kosit{color:#3d4f5f;font-size:.84rem}.syn{color:#5b6b7a}.sev{font-size:.78rem;font-weight:600}.sev-fatal{color:#a3271c}.sev-warning{color:#8a5a00}.sev-information{color:#3d4f5f}tr:target{background:#fff6d6}.fine,.note{font-size:.88rem;color:#3d4f5f}footer{color:#3d4f5f;font-size:.86rem}footer p{margin:.6rem 0}.cta{display:inline-block;background:#0b5f8a;color:#fff;padding:.6rem 1rem;border-radius:10px;text-decoration:none;font-weight:600;margin:.2rem .4rem .2rem 0}.cta.alt{background:#fff;color:#0b5f8a;border:1px solid #0b5f8a}code{overflow-wrap:anywhere}</style>
</head>
<body>
<main>
<p class="eyebrow"><a href="./" hreflang="en">E-invoice Preflight</a> · <a href="e-rechnung-pruefen.html">E-Rechnung prüfen</a> · <a href="leitweg-id-pruefen.html">Leitweg-ID prüfen</a> · <a href="gutschrift-e-rechnung.html">Gutschrift als E-Rechnung</a> · <a href="zugferd-fehler.html">ZUGFeRD-Fehler</a></p>
<header>
<h1>XRechnung-Fehler: welcher Fehler welchen Code auslöst</h1>
<p class="lede">Lehnt der KoSIT-Validator oder die Rechnungseingangsplattform Ihre XRechnung ab, steht im Prüfbericht ein Code wie <code>BR-DE-15</code> und ein knapper Satz der KoSIT. Diese Seite geht den umgekehrten Weg: Wir haben ${c.total} typische Fehler einzeln in eine sonst gültige XRechnung eingebaut und notiert, welcher Code kommt. ${c.rejected} davon führten zur Ablehnung, ${c.warned} nur zu einer Warnung und ${c.info} zu einem bloßen Hinweis. Darunter stehen alle ${rows.length} Codes der XRechnung-Regeln mit einer Zeile, was zu tun ist; jeder BR-DE-, CVD- und BR-TMP-Code sowie BR-DEX-01, -09 und -15 führt zu seiner <a href="rules/de/">ausführlichen Erklärung</a> mit Ursachen und korrigiertem XML.</p>
<p><a class="cta" href="./?profil=xrechnung#drop">XRechnung kostenlos prüfen</a> <a class="cta alt" href="xrechnung-erstellen.html">XRechnung erstellen</a></p>
</header>
<section id="messung">
<h2>Welcher Fehler welchen Code auslöst</h2>
<p>Ausgangspunkt ist die Beispielrechnung des <a href="xrechnung-erstellen.html">XRechnung-Erstellers</a> (XRechnung 3.0, UBL), die alle Regeln besteht. In jede Kopie wurde genau ein Fehler eingebaut und die Datei mit den offiziellen Schematron-Regeln von CEN (EN 16931) und KoSIT geprüft, so wie der Prüfer sie im Browser ausführt. <strong>Ablehnung</strong> heißt: ein Fehler, an dem der Validator die Datei scheitern lässt.</p>
<div class="table-wrap"><table class="stack">
<thead><tr><th scope="col">Eingebauter Fehler</th><th scope="col">Offizielle Regeln</th><th scope="col">Zusätzliche Prüfung dieses Werkzeugs</th></tr></thead>
<tbody>
${measured}
</tbody></table></div>
<p class="note">Gemessen am 29. November 2026 mit <code>xrechnung-fehler-bench.mjs</code>; der Test der Seite wiederholt die Messung. Geprüft wurden nur die Schematron-Regeln, nicht das XML-Schema: ein Schema-Prüfer lehnt das Datum 15.10.2026 in UBL zusätzlich ab. Auffällig: eine Telefonnummer „k. A.“, eine E-Mail ohne @, eine ungültige IBAN und die veraltete Version 2.3 kommen mit einer Warnung durch; drei Fehler (Skonto-Format, „k. A.“ und die 384 ohne Bezug) finden nur die offiziellen Regeln, nicht die zusätzlichen Prüfungen; doppelte Anhangsnamen weisen die zusätzlichen Prüfungen seit 30. November 2026 selbst ab (INV-073, <a href="e-rechnung-anhang.html">Anhänge in der E-Rechnung</a>); beim fehlenden Leistungsdatum warnen die zusätzlichen Prüfungen seit 30. November 2026 (XR-014, <a href="e-rechnung-pflichtangaben.html">Pflichtangaben der E-Rechnung</a>). Der Prüfer führt deshalb beide aus. Welche Skonto-Schreibweisen BR-DE-18 abweist, gemessen: <a href="skonto-e-rechnung.html">Skonto in der E-Rechnung</a>.</p>
</section>
${body}
<section>
<h2>So lesen Sie den Prüfbericht</h2>
<p>Ein Code wie <code>BR-DE-23-a</code> nennt die Regel, die Kürzel in Klammern die Felder der Norm: <code>BT-</code> ist ein einzelnes Feld (Business Term), <code>BG-</code> eine Gruppe (Business Group). Codes ohne <code>DE</code>, etwa <code>BR-61</code> oder <code>BR-CO-26</code>, stammen aus der europäischen Norm EN 16931; die Rechenregeln BR-CO-10 bis BR-CO-17 misst die Seite <a href="e-rechnung-rundungsdifferenz.html">Rundungsdifferenz in der E-Rechnung</a>, die Regeln BR-IC-01 bis BR-IC-12 für steuerfreie Lieferungen ins EU-Ausland die Seite <a href="e-rechnung-innergemeinschaftliche-lieferung.html">Innergemeinschaftliche Lieferung als E-Rechnung</a>. Alle erklärt die <a href="what-does-this-e-invoice-error-code-mean.html" hreflang="en">Referenz der EN-16931-Regeln</a> (englisch). <em>Fehler</em> führt zur Ablehnung, <em>Warnung</em> und <em>Hinweis</em> nicht.</p>
<p class="fine">Die Texte der KoSIT stammen aus den Schematron-Dateien von <a href="https://github.com/itplr-kosit/xrechnung-schematron" rel="noopener">itplr-kosit/xrechnung-schematron</a> (${esc(src.source)}, Stand ${esc(commit)}), dieselben, die der Prüfer ausführt. Die Spalte „Was zu tun ist“ wurde für dieses Werkzeug geschrieben und ist keine Auslegung der KoSIT; maßgeblich bleiben der Text der KoSIT und der Empfänger Ihrer Rechnung.</p>
</section>
<section>
<h2>Für Steuerberater und Rechnungsteams</h2>
<p>Ein kostenpflichtiger Dienst, der jede verletzte Regel so auf Deutsch erklärt, eine korrigierte Datei vorschlägt und die Rechnungen vieler Mandanten auf einmal prüft, ist in Entwicklung. Noch ist nichts zu kaufen: <a href="https://marisstella.app/industries/eu-e-invoicing/">Frühzugang und Fristen</a>.</p>
</section>
<section id="faq">
<h2>Häufige Fragen</h2>
${faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join("\n")}
</section>
<footer>
<p><strong>Ohne Gewähr (no warranty).</strong> Dieses Werkzeug ist kostenlos und wird ohne jede ausdrückliche oder stillschweigende Gewährleistung bereitgestellt. Es ist keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung und ersetzt keine fachkundige Person (not legal, tax, financial, or accounting advice). <strong>Prüfen Sie das Ergebnis selbst, bevor Sie sich darauf verlassen.</strong> Soweit gesetzlich zulässig, haften die Autoren nicht für Schäden aus der Nutzung.</p>
<p><strong>Nichts verlässt Ihren Browser.</strong> Diese Seite lädt kein Skript und zählt nichts; der Prüfer läuft lokal und zählt nur anonym und nur auf Ihrem Gerät, dass geprüft wurde, nie den Inhalt einer Rechnung. Maßgeblich sind die aktuellen Regeln der KoSIT.</p>
<p class="support">Free to use and source available. Kostenlos und quelloffen: der <a href="LICENSE" rel="noopener">Code steht unter der FSL-1.1-MIT-Lizenz</a>; <a href="https://github.com/sponsors/Duncan-Haywood">GitHub Sponsors</a> ist freiwillig und ändert nichts an dem, was das Werkzeug tut.</p>
</footer>
</main>
</body></html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL("./xrechnung-fehler.html", import.meta.url), renderPage());
  console.log("wrote xrechnung-fehler.html");
}
