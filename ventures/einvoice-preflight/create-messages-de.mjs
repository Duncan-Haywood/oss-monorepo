// The creator's messages (generate.mjs) in German, for xrechnung-erstellen.html. Matched on the
// English text, so a message changed in generate.mjs falls back to English until it is added here;
// create-messages-de.test.mjs fails when a message the German form can produce has no German text.
// Croatian and French messages are left out: the German page offers neither profile.

const ROLE = { seller: "Verkäufer", buyer: "Käufer" };
const KIND = { charge: "Zuschlag", allowance: "Abschlag" };

/** [pattern, German text or function of the match]. Patterns are anchored on the whole message. */
export const DE_MESSAGES = [
  [/^Currency must be a 3-letter ISO 4217 code such as EUR\.$/, "Die Währung ist ein dreistelliger ISO-4217-Code wie EUR."],
  [/^Invoice number is required\.$/, "Die Rechnungsnummer fehlt."],
  [/^Issue date must be a real date as YYYY-MM-DD\.$/, "Das Rechnungsdatum muss ein gültiges Datum sein."],
  [/^Due date must be a real date as YYYY-MM-DD\.$/, "Das Fälligkeitsdatum muss ein gültiges Datum sein."],
  [/^Due date is before the issue date\.$/, "Das Fälligkeitsdatum liegt vor dem Rechnungsdatum."],
  [/^The (seller|buyer)'s name is required\.$/, (m) => `Der Name des ${m[1] === "seller" ? "Verkäufers" : "Käufers"} fehlt.`],
  [/^The (seller|buyer)'s country must be a 2-letter ISO code such as DE\.$/, (m) => `Das Land des ${m[1] === "seller" ? "Verkäufers" : "Käufers"} ist ein zweistelliger ISO-Code wie DE.`],
  [/^The seller's city is required\.$/, "Der Ort des Verkäufers fehlt."],
  [/^The seller needs a VAT ID or a national tax number \(EN 16931 rule BR-CO-9 \/ BT-31 or BT-32\)\.$/, "Der Verkäufer braucht eine USt-IdNr. oder eine Steuernummer (EN 16931, BR-CO-9: BT-31 oder BT-32)."],
  [/^VAT ID should start with a 2-letter country prefix, e\.g\. DE136695976\.$/, "Die USt-IdNr. beginnt mit dem Länderkürzel, z. B. DE136695976."],
  [/^XRechnung requires a buyer reference \(BT-10\)/, "Die XRechnung verlangt eine Käuferreferenz (BT-10): bei Behörden die Leitweg-ID, sonst die Referenz, die Ihr Kunde vorgibt (z. B. seine Kunden- oder Kostenstellennummer)."],
  [/^XRechnung requires a seller contact with name, phone and email/, "Die XRechnung verlangt einen Ansprechpartner des Verkäufers mit Name, Telefon und E-Mail (BR-DE-2, -5, -6, -7)."],
  [/^XRechnung requires the seller's street and postal code/, "Die XRechnung verlangt Straße und Postleitzahl des Verkäufers (BR-DE-3, BR-DE-4)."],
  [/^XRechnung requires the buyer's city and post code/, "Die XRechnung verlangt Ort und Postleitzahl des Kunden (BR-DE-8, BR-DE-9)."],
  [/^XRechnung requires payment instructions \(BR-DE-1\)/, "Die XRechnung verlangt Zahlungsangaben (BR-DE-1): tragen Sie eine IBAN ein."],
  [/^Peppol BIS requires a buyer reference or an order reference/, "Peppol BIS verlangt eine Käuferreferenz oder eine Bestellnummer (PEPPOL-EN16931-R003)."],
  [/^Peppol and XRechnung require the seller's electronic address \(BT-34\)/, "Die XRechnung verlangt die elektronische Adresse des Verkäufers (BT-34), z. B. Schema EM mit Ihrer Rechnungs-E-Mail."],
  [/^Peppol and XRechnung require the buyer's electronic address \(BT-49\)/, "Die XRechnung verlangt die elektronische Adresse des Käufers (BT-49), z. B. Schema EM mit der E-Mail für Eingangsrechnungen; bei Behörden Schema 0204 mit der Leitweg-ID."],
  [/^At least one line is required\.$/, "Die Rechnung braucht mindestens eine Position."],
  [/^VAT percent must be a number from 0 to 100\.$/, "Der Steuersatz ist eine Zahl von 0 bis 100."],
  [/^VAT category must be one of (.+)\.$/, (m) => `Die Steuerkategorie ist eine von ${m[1]}.`],
  [/^Standard-rated \(S\) needs a rate above 0\./, "Die Kategorie S (Regelsteuersatz) braucht einen Satz über 0. Für 0 % wählen Sie Z, E, AE, K, G oder O."],
  [/^Category (\w+) is a 0% category; set tax_percent to 0\.$/, (m) => `Die Kategorie ${m[1]} ist eine 0-%-Kategorie: setzen Sie den Steuersatz auf 0.`],
  [/^Category (\w+) needs an exemption reason/, (m) => `Die Kategorie ${m[1]} braucht einen Befreiungsgrund (BT-120), z. B. „Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)“ (AE), „Steuerfreie innergemeinschaftliche Lieferung“ (K) oder „Kleinunternehmer gemäß § 19 UStG“ (E).`],
  [/^Line description is required\.$/, "Die Positionsbezeichnung fehlt."],
  [/^Quantity must be a non-zero number\.$/, "Die Menge muss eine Zahl ungleich 0 sein."],
  [/^Unit price must be a number, 0 or more/, "Der Einzelpreis ist eine Zahl ab 0 (für Erstattungen eine Rechnungskorrektur erstellen)."],
  [/^Unknown unit "(.*)"\./, (m) => `Unbekannte Einheit „${m[1]}“. Wählen Sie eine Einheit aus der Liste.`],
  [/^The (charge|allowance) amount must be a number above 0\.$/, (m) => `Der Betrag des ${m[1] === "charge" ? "Zuschlags" : "Abschlags"} muss über 0 liegen.`],
  [/^A document-level (charge|allowance) needs a reason/, (m) => `Ein ${KIND[m[1]]} auf die ganze Rechnung braucht einen Grund, z. B. „${m[1] === "charge" ? "Versand" : "Skonto"}“ (${m[1] === "charge" ? "BR-38" : "BR-33"}).`],
  [/^VAT category (\w+) ([\d.]+) % has more than one exemption reason code/, (m) => `In der Steuerkategorie ${m[1]} ${m[2]} % stehen mehrere Befreiungscodes; eine Zeile der Steueraufschlüsselung trägt nur einen (BT-121): auf getrennte Rechnungen verteilen.`],
  [/^The allowances in VAT category (\w+) ([\d.]+) % are larger than/, (m) => `Die Abschläge in der Steuerkategorie ${m[1]} ${m[2]} % sind größer als Positionen und Zuschläge darin: die Bemessungsgrundlage würde negativ.`],
  [/^Prepaid amount must be a number, 0 or more\.$/, "Der bereits gezahlte Betrag ist eine Zahl ab 0."],
  [/^Prepaid amount is larger than the invoice total\.$/, "Der bereits gezahlte Betrag ist größer als der Rechnungsbetrag."],
  [/^A credit note should name the invoice it corrects \(BT-25\)\.$/, "Eine Rechnungskorrektur sollte die Rechnung nennen, die sie korrigiert (BT-25)."],
  [/^The original invoice's date must be a real date/, "Das Datum der ursprünglichen Rechnung muss ein gültiges Datum sein."],
  [/^Period start and end must be real dates/, "Beginn und Ende des Leistungszeitraums müssen gültige Daten sein."],
  [/^Period end is before its start\.$/, "Das Ende des Leistungszeitraums liegt vor seinem Beginn."],
  [/^Delivery date must be a real date/, "Das Liefer- oder Leistungsdatum muss ein gültiges Datum sein."],
  [/^XRechnung asks for the date of supply/, "Die XRechnung verlangt den Zeitpunkt der Lieferung oder Leistung: ein Liefer-/Leistungsdatum (BT-72) oder einen Leistungszeitraum (BG-14) (BR-DE-TMP-32). § 14 Abs. 4 Nr. 6 UStG verlangt ihn ohnehin auf der Rechnung."],
  [/^A line not subject to VAT \(O\) cannot share an invoice/, "Eine nicht steuerbare Position (O) kann nicht mit Positionen anderer Steuerkategorien auf einer Rechnung stehen (BR-O-11, BR-O-12): auf getrennte Rechnungen verteilen."],
  [/^An invoice whose lines are not subject to VAT \(O\) must not carry the (seller|buyer)'s VAT ID/, (m) => `Eine Rechnung mit nicht steuerbaren Positionen (O) darf keine USt-IdNr. des ${m[1] === "seller" ? "Verkäufers" : "Käufers"} enthalten (BR-O-02).${m[1] === "seller" ? " Geben Sie stattdessen eine Registernummer an (Verkäuferkennung)." : ""}`],
  [/^With no VAT ID \(category O\), identify the seller/, "Ohne USt-IdNr. (Kategorie O) braucht der Verkäufer eine Kennung: Handelsregisternummer oder Lieferantennummer (BR-CO-26)."],
  [/^With no VAT ID, EN 16931 still needs a seller identifier/, "Ohne USt-IdNr. verlangt EN 16931 trotzdem eine Verkäuferkennung (BR-CO-26: BT-29, BT-30 oder BT-31); die Steuernummer (BT-32) zählt dafür nicht. Tragen Sie eine Registernummer (z. B. HRB 12345) oder die Lieferantennummer ein, die Ihr Kunde Ihnen gegeben hat."],
  [/^Reverse charge \(AE\) needs the buyer's VAT ID/, "Bei Steuerschuldnerschaft des Leistungsempfängers (AE, § 13b UStG) verlangt EN 16931 die USt-IdNr. des Kunden (BT-48) oder seine Registernummer (BT-47) (BR-AE-02): fragen Sie Ihren Kunden nach seiner USt-IdNr. oder tragen Sie seine Handelsregisternummer (z. B. HRB 12345) ein."],
  [/^Deliver-to country must be a 2-letter ISO code/, "Das Lieferland ist ein zweistelliger ISO-Code (BT-80)."],
  [/^XRechnung requires the deliver-to city \(BT-77\) and post code \(BT-78\)/, "Die XRechnung verlangt zum Lieferland auch Ort (BT-77) und Postleitzahl (BT-78) der Lieferanschrift (BR-DE-10, BR-DE-11). Liefern Sie in das Land des Käufers, wird seine Anschrift verwendet; sonst lassen Sie das Lieferland leer."],
  [/^An intra-community supply \(K\) needs the delivery date or the invoicing period/, "Eine innergemeinschaftliche Lieferung (K) braucht das Lieferdatum oder den Leistungszeitraum (BR-IC-11)."],
  [/^Format must be "ubl" or "cii"\.$/, "Das Format ist UBL oder CII."],
  [/^A credit note is written with type code 381/, "Eine Rechnungskorrektur hat immer den Code 381; lassen Sie die Rechnungsart leer."],
  [/^Type code "(.*)" is not one this creator writes\./, (m) => `Den Code „${m[1]}“ schreibt dieser Ersteller nicht. Möglich sind 380 (Rechnung), 326 (Teilrechnung), 386 (Vorauszahlungsrechnung), 875 (Abschlagsrechnung, Bau), 876 (Teilschlussrechnung, Bau) und 877 (Schlussrechnung, Bau).`],
  [/^XRechnung's BR-DE-17 warns on 386/, "Die XRechnung-Regel BR-DE-17 warnt bei 386: Sie sieht 326, 380, 384, 389, 381 und 875 bis 877 vor. Am Bau ist eine Abschlagsrechnung 875; fragen Sie den Auftraggeber, welchen Code er annimmt."],
  [/^A prepayment invoice \(386\) bills the deposit itself/, "Eine Vorauszahlungsrechnung (386) stellt die Vorauszahlung selbst in Rechnung; ein bereits gezahlter Betrag (BT-113) gehört in die Schlussrechnung."],
  [/^preceding_invoices must be a list/, "Die Abschlagsrechnungen sind eine Liste von Nummern (mit Datum)."],
  [/^Each preceding invoice needs its number \(BT-25\)\.$/, "Jede genannte Abschlagsrechnung braucht ihre Nummer (BT-25)."],
  [/^A preceding invoice's date must be a real date/, "Das Datum einer genannten Abschlagsrechnung muss ein gültiges Datum sein."],
  [/^A final invoice usually settles the progress invoices before it/, "Eine Schlussrechnung rechnet in der Regel die Abschlagsrechnungen davor ab: Tragen Sie unter „Bereits gezahlt“ ein, was auf sie gezahlt wurde (BT-113), und nennen Sie sie (BT-25), oder klären Sie mit Ihrer Steuerberatung, wie Sie sie abrechnen (§ 14 Abs. 5 UStG)."],
];

/** The message in German, or the English text when there is none. */
export function messageDe(message) {
  for (const [re, de] of DE_MESSAGES) {
    const m = re.exec(message);
    if (m) return typeof de === "function" ? de(m) : de;
  }
  return message;
}

/** A message path (seller.city, lines[0].unit_price) as German field names. */
const FIELD = {
  number: "Rechnungsnummer", issue_date: "Rechnungsdatum", due_date: "Fälligkeit", currency: "Währung",
  buyer_reference: "Käuferreferenz", payment: "Zahlung", lines: "Positionen", prepaid: "Bereits gezahlt",
  original_invoice: "Ursprüngliche Rechnung", original_invoice_date: "Datum der ursprünglichen Rechnung",
  type_code: "Rechnungsart", preceding_invoices: "Abschlagsrechnungen",
  period: "Leistungszeitraum", delivery_date: "Liefer-/Leistungsdatum", delivery_country: "Lieferland",
  delivery_address: "Lieferanschrift", allowances: "Abschläge", charges: "Zuschläge", format: "Format",
  name: "Name", city: "Ort", street: "Straße", postal_code: "PLZ", country: "Land", vat_id: "USt-IdNr.",
  company_id: "Verkäuferkennung", contact: "Ansprechpartner", endpoint: "Elektronische Adresse",
  description: "Bezeichnung", quantity: "Menge", unit: "Einheit", unit_price: "Einzelpreis",
  tax_percent: "USt-Satz", tax_category: "Steuerkategorie", tax_reason: "Befreiungsgrund", amount: "Betrag", reason: "Grund",
};
export function pathDe(path) {
  return String(path).split(".").map((part) => {
    const m = /^(\w+)\[(\d+)\]$/.exec(part);
    if (m) return `${{ lines: "Position", allowances: "Abschlag", charges: "Zuschlag", preceding_invoices: "Abschlagsrechnung" }[m[1]] || m[1]} ${Number(m[2]) + 1}`;
    return ROLE[part] || FIELD[part] || part;
  }).join(" · ");
}
