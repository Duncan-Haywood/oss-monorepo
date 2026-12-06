// Six German invoices as the creator's form fills them on xrechnung-erstellen.html ("Beispiel laden").
// xrechnung-erstellen-bench.mjs writes each one as XRechnung UBL, XRechnung CII and a ZUGFeRD PDF and
// checks it with the official rules, so the page's examples are the measured ones.
//
// All names, addresses and numbers are made up. The VAT IDs DE136695976, DE298765435 and ATU13585627 have valid
// check digits; the IBAN is the Bundesbank's well-known test IBAN; the Leitweg-ID's check digits are
// valid (leitweg-id-bench.mjs). The VAT treatment of each case is the example's premise, not advice:
// whether § 13b or § 19 UStG applies to a real sale is for the seller and their tax adviser.

const seller = {
  name: "Muster Software GmbH", street: "Hauptstraße 1", postal_code: "10115", city: "Berlin", country: "DE",
  vat_id: "DE136695976", tax_number: "", company_id: "", legal_id: "",
  endpoint_scheme: "EM", endpoint_id: "rechnung@muster.example",
  contact_name: "Erika Muster", contact_phone: "+49 30 123456", contact_email: "rechnung@muster.example",
};
const buyer = {
  name: "Kunde AG", street: "Marktplatz 2", postal_code: "20095", city: "Hamburg", country: "DE",
  vat_id: "", legal_id: "", endpoint_scheme: "EM", endpoint_id: "eingangsrechnung@kunde.example",
};
const payment = { iban: "DE02120300000000202051", bic: "BYLADEM1001", account_name: "Muster Software GmbH" };
const base = (fields = {}) => ({
  document_type: "invoice", buyer_reference: "KD-4711", order_reference: "", despatch_reference: "", contract_reference: "", project_reference: "",
  original_invoice: "", original_invoice_date: "",
  prepaid: "0", terms: "Zahlbar innerhalb von 30 Tagen ohne Abzug", delivery_country: "", ...fields,
});

/** key -> { label, seller, buyer, payment, fields, lines, adjustments }. Labels are the page's. */
export const DE_EXAMPLES = {
  regel: {
    label: "Rechnung mit 19 % und 7 % USt",
    seller, buyer, payment,
    fields: base({ number: "RE-2026-001" }),
    sameDeliveryDate: true,
    lines: [
      { description: "Beratung", quantity: 2, unit: "HUR", unit_price: 100, tax_percent: 19 },
      { description: "Handbuch (gedruckt)", quantity: 3, unit: "C62", unit_price: 50, tax_percent: 7 },
    ],
    adjustments: [{ type: "charge", reason: "Versand", amount: 4.9, tax_percent: 7 }],
  },
  behoerde: {
    label: "Rechnung an eine Behörde (Leitweg-ID)",
    seller, payment,
    buyer: { ...buyer, name: "Stadt Musterstadt, Amt für Digitales", street: "Rathausplatz 1", postal_code: "12345", city: "Musterstadt", endpoint_scheme: "0204", endpoint_id: "04011000-12345-03" },
    fields: base({ number: "RE-2026-002", buyer_reference: "04011000-12345-03", order_reference: "BEST-2026-118" }),
    sameDeliveryDate: true,
    lines: [{ description: "Wartung Fachverfahren, Oktober 2026", quantity: 1, unit: "MON", unit_price: 850, tax_percent: 19 }],
    adjustments: [],
  },
  kleinunternehmer: {
    label: "Kleinunternehmer (§ 19 UStG)",
    seller: { ...seller, name: "Erika Muster Webdesign", vat_id: "", tax_number: "12/345/67890", company_id: "Lieferantennr. 20417" },
    buyer, payment: { ...payment, account_name: "Erika Muster" },
    fields: base({ number: "2026-014" }),
    sameDeliveryDate: true,
    lines: [{ description: "Webdesign", quantity: 10, unit: "HUR", unit_price: 60, tax_percent: 0, tax_category: "E", tax_reason: "Kleinunternehmer gemäß § 19 UStG" }],
    adjustments: [],
  },
  bauleistung: {
    label: "Bauleistung, Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)",
    seller: { ...seller, name: "Muster Elektro GmbH", contact_name: "Max Muster", endpoint_id: "rechnung@muster-elektro.example", contact_email: "rechnung@muster-elektro.example" },
    buyer: { ...buyer, name: "Bau Beispiel GmbH", vat_id: "DE298765435" },
    payment: { ...payment, account_name: "Muster Elektro GmbH" },
    fields: base({ number: "RE-2026-031", project_reference: "Bauvorhaben Hafenstraße 8" }),
    sameDeliveryDate: true,
    lines: [
      { description: "Elektroinstallation 2. OG", quantity: 32, unit: "HUR", unit_price: 68, tax_percent: 0, tax_category: "AE", tax_reason: "Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)" },
      { description: "Installationsmaterial", quantity: 1, unit: "SET", unit_price: 740, tax_percent: 0, tax_category: "AE", tax_reason: "Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)" },
    ],
    adjustments: [],
  },
  eu: {
    label: "Innergemeinschaftliche Lieferung nach Österreich",
    seller, payment,
    buyer: { ...buyer, name: "Beispiel Handels GmbH", street: "Ringstraße 5", postal_code: "1010", city: "Wien", country: "AT", vat_id: "ATU13585627", endpoint_id: "office@beispiel.example" },
    fields: base({ number: "RE-2026-040", buyer_reference: "AT-PO-5521" }),
    sameDeliveryDate: true,
    lines: [{ description: "Netzwerk-Switch, 24 Ports", quantity: 4, unit: "C62", unit_price: 310, tax_percent: 0, tax_category: "K", tax_reason: "Steuerfreie innergemeinschaftliche Lieferung (§ 4 Nr. 1 Buchst. b, § 6a UStG)" }],
    adjustments: [],
  },
  gutschrift: {
    label: "Rechnungskorrektur (Gutschrift im Sinne einer Stornorechnung)",
    seller, buyer, payment,
    fields: base({ document_type: "credit_note", number: "GS-2026-003", original_invoice: "RE-2026-001", terms: "Der Betrag wird Ihrem Konto gutgeschrieben" }),
    sameDeliveryDate: true,
    originalDateFromIssue: true,
    lines: [{ description: "Beratung, zu viel berechnet", quantity: 1, unit: "HUR", unit_price: 100, tax_percent: 19 }],
    adjustments: [],
  },
};

/** The example as a generate.mjs draft, dated `date` (YYYY-MM-DD): what the form would send. */
export function draftFor(key, date = "2026-11-02") {
  const ex = DE_EXAMPLES[key];
  const f = ex.fields;
  const party = (p) => {
    const out = { name: p.name, street: p.street, postal_code: p.postal_code, city: p.city, country: p.country, vat_id: p.vat_id, tax_number: p.tax_number, company_id: p.company_id, legal_id: p.legal_id };
    if (p.endpoint_id) out.endpoint = { scheme: p.endpoint_scheme, id: p.endpoint_id };
    if (p.contact_name || p.contact_phone || p.contact_email) out.contact = { name: p.contact_name, phone: p.contact_phone, email: p.contact_email };
    return out;
  };
  const adj = { allowances: [], charges: [] };
  for (const { type, ...rest } of ex.adjustments) (type === "allowance" ? adj.allowances : adj.charges).push(rest);
  return {
    document_type: f.document_type, number: f.number, issue_date: date, due_date: "", currency: "EUR",
    buyer_reference: f.buyer_reference, order_reference: f.order_reference, original_invoice: f.original_invoice,
    despatch_reference: f.despatch_reference, contract_reference: f.contract_reference, project_reference: f.project_reference,
    original_invoice_date: ex.originalDateFromIssue ? date : f.original_invoice_date,
    prepaid: f.prepaid, terms: f.terms, seller: party(ex.seller), buyer: party(ex.buyer),
    lines: ex.lines.map((l) => ({ quantity: 1, unit: "C62", tax_category: "", tax_reason: "", ...l })),
    delivery_date: ex.sameDeliveryDate ? date : "", period: { start: "", end: "" }, delivery_country: f.delivery_country,
    ...adj, payment: { ...ex.payment },
  };
}
