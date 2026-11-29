// Which invoice formats a German business may still send, by the year the supply is made.
//
// Used by e-rechnung-pflicht-2027.html (in the browser) and bound to it by
// e-rechnung-pflicht-2027.test.mjs. Every rule below rests on a sentence quoted in
// ../einvoice-pro/apps/einvoice-site/docs/SOURCE-RECHECK-2026-11-27.md (BMF FAQ question 11,
// read directly on 2026-11-27) or on the statute pages the other German pages already cite
// (§ 33 and § 34a UStDV):
//
//   - since 1 Jan 2025 every domestic business must be able to receive an e-invoice;
//   - 2025 and 2026: any issuer may send a "sonstige Rechnung" instead: paper always, another
//     electronic format (a PDF by email) only if the recipient agrees;
//   - 2027: the same, but only for an issuer whose prior-year (2026) Gesamtumsatz was at most
//     800,000 euro; an EDI procedure that is not an e-invoice stays allowed for everyone;
//   - from 2028: domestic B2B invoices are e-invoices (EN 16931), with the standing exceptions:
//     Kleinunternehmer (§ 34a UStDV) and Kleinbetragsrechnungen up to 250 euro gross
//     (§ 33 UStDV, not for supplies under §§ 3c, 6a, 13b UStG).
//
// This is a summary of those rules, not tax advice; it says nothing about Anzahlungen,
// tax-exempt supplies or a group (Organschaft), which the page sends to a Steuerberater.

export const GRENZE_2027 = 800000;
export const ERSTES_JAHR = 2025;
export const LETZTES_JAHR = 2029;

/** Each format's verdict: "ja" (allowed), "zustimmung" (allowed if the recipient agrees), "nein". */
export const FORMATE = ["eRechnung", "papier", "pdf", "edi"];

export const FORMAT_NAMEN = {
  eRechnung: "E-Rechnung (XRechnung, ZUGFeRD ab EN 16931)",
  papier: "Papierrechnung",
  pdf: "PDF oder anderes elektronisches Format",
  edi: "EDI-Verfahren, das keine E-Rechnung ist",
};

const OLD_RULES = { eRechnung: "zustimmung", papier: "ja", pdf: "zustimmung", edi: "zustimmung" };
const TRANSITION = { eRechnung: "ja", papier: "ja", pdf: "zustimmung", edi: "zustimmung" };
const EXCEPTION = TRANSITION;
const MANDATE_2027 = { eRechnung: "ja", papier: "nein", pdf: "nein", edi: "zustimmung" };
const MANDATE = { eRechnung: "ja", papier: "nein", pdf: "nein", edi: "nein" };

/**
 * @param {object} f
 * @param {number} f.jahr year the supply is made (Leistung ausgeführt), 2025..2029
 * @param {"inland"|"privat"|"ausland"} f.empfaenger a business in Germany, a private person, a business abroad
 * @param {number|null} [f.vorjahresumsatz] the issuer's Gesamtumsatz in the year before (needed for 2027 only)
 * @param {boolean} [f.kleinunternehmer] the issuer uses § 19 UStG
 * @param {boolean} [f.kleinbetrag] the invoice is at most 250 euro gross
 * @param {boolean} [f.p13b] the supply is under § 13b UStG (reverse charge, e.g. Bauleistungen)
 * @returns {{ok: true, pflicht: boolean, regel: string, formate: Record<string,string>, hinweis: string[]} | {ok: false, fehler: string}}
 */
export function eRechnungRegel(f) {
  const jahr = Number(f.jahr);
  if (!Number.isInteger(jahr) || jahr < ERSTES_JAHR || jahr > LETZTES_JAHR) {
    return { ok: false, fehler: `Bitte ein Jahr von ${ERSTES_JAHR} bis ${LETZTES_JAHR} wählen.` };
  }
  if (!["inland", "privat", "ausland"].includes(f.empfaenger)) {
    return { ok: false, fehler: "Bitte angeben, wer die Rechnung bekommt." };
  }
  const hinweis = [];
  if (f.empfaenger !== "inland") {
    return {
      ok: true,
      pflicht: false,
      regel: f.empfaenger === "privat" ? "privat" : "ausland",
      formate: { ...OLD_RULES },
      hinweis: [
        f.empfaenger === "privat"
          ? "Die E-Rechnungspflicht gilt nur zwischen Unternehmen. An Privatpersonen bleibt es bei Papier oder, mit Zustimmung, einer elektronischen Rechnung."
          : "Die deutsche E-Rechnungspflicht gilt für Rechnungen an Unternehmen im Inland. Für Kunden im Ausland können dort eigene Regeln gelten.",
      ],
    };
  }
  if (f.kleinunternehmer) {
    return {
      ok: true,
      pflicht: false,
      regel: "kleinunternehmer",
      formate: { ...EXCEPTION },
      hinweis: ["Als Kleinunternehmer (§ 19 UStG) dürfen Sie nach § 34a UStDV immer eine sonstige Rechnung schicken, auch ab 2028. Empfangen können müssen Sie E-Rechnungen trotzdem."],
    };
  }
  if (f.kleinbetrag && !f.p13b) {
    return {
      ok: true,
      pflicht: false,
      regel: "kleinbetrag",
      formate: { ...EXCEPTION },
      hinweis: ["Eine Rechnung bis 250 Euro brutto (Kleinbetragsrechnung, § 33 UStDV) darf immer eine sonstige Rechnung sein, außer bei Leistungen nach §§ 3c, 6a und 13b UStG."],
    };
  }
  if (f.kleinbetrag && f.p13b) {
    hinweis.push("Die Ausnahme für Kleinbetragsrechnungen gilt nicht für Leistungen nach § 13b UStG; es gelten die allgemeinen Fristen.");
  }
  if (jahr <= 2026) {
    hinweis.push("Allgemeine Übergangsfrist bis 31.12.2026: Papier geht immer, ein PDF per E-Mail nur mit Zustimmung des Empfängers.");
    return { ok: true, pflicht: false, regel: "uebergang", formate: { ...TRANSITION }, hinweis };
  }
  if (jahr === 2027) {
    const u = f.vorjahresumsatz;
    if (u === null || u === undefined || u === "" || !Number.isFinite(Number(u)) || Number(u) < 0) {
      return { ok: false, fehler: "Für 2027 kommt es auf den Gesamtumsatz 2026 an: bitte eingeben." };
    }
    if (Number(u) <= GRENZE_2027) {
      hinweis.push("Gesamtumsatz 2026 höchstens 800.000 Euro: Die Übergangsfrist verlängert sich für Sie bis 31.12.2027.");
      return { ok: true, pflicht: false, regel: "uebergang-800k", formate: { ...TRANSITION }, hinweis };
    }
    hinweis.push("Gesamtumsatz 2026 über 800.000 Euro: Für Leistungen ab 1.1.2027 brauchen Sie E-Rechnungen. Ein bestehendes EDI-Verfahren darf noch bis 31.12.2027 laufen.");
    return { ok: true, pflicht: true, regel: "pflicht-2027", formate: { ...MANDATE_2027 }, hinweis };
  }
  hinweis.push("Ab 1.1.2028 müssen alle inländischen B2B-Rechnungen E-Rechnungen sein. Ein EDI-Verfahren geht nur noch, wenn es die Anforderungen an eine E-Rechnung erfüllt.");
  return { ok: true, pflicht: true, regel: "pflicht", formate: { ...MANDATE }, hinweis };
}

/** The decision table the page prints: one row per case, every format's verdict. */
export function entscheidungsTabelle() {
  const fall = (label, input) => ({ label, input, out: eRechnungRegel(input) });
  return [
    fall("2025 oder 2026, jede Umsatzgröße", { jahr: 2026, empfaenger: "inland" }),
    fall("2027, Gesamtumsatz 2026 bis 800.000 €", { jahr: 2027, empfaenger: "inland", vorjahresumsatz: 800000 }),
    fall("2027, Gesamtumsatz 2026 über 800.000 €", { jahr: 2027, empfaenger: "inland", vorjahresumsatz: 800001 }),
    fall("ab 2028, jede Umsatzgröße", { jahr: 2028, empfaenger: "inland" }),
    fall("Kleinunternehmer (§ 19 UStG), jedes Jahr", { jahr: 2028, empfaenger: "inland", kleinunternehmer: true }),
    fall("Rechnung bis 250 € brutto, ohne § 13b", { jahr: 2028, empfaenger: "inland", kleinbetrag: true }),
    fall("Rechnung bis 250 € brutto, § 13b (z. B. Bauleistung)", { jahr: 2028, empfaenger: "inland", kleinbetrag: true, p13b: true }),
    fall("Kunde ist Privatperson", { jahr: 2028, empfaenger: "privat" }),
  ];
}

export const VERDICT_TEXT = { ja: "ja", zustimmung: "nur mit Zustimmung", nein: "nein" };
