// Six French invoices as the creator's form fills them on creer-facture-electronique.html
// (« Charger l'exemple »). creer-facture-electronique-bench.mjs writes each one as a Factur-X PDF,
// CII and UBL with the France profile and checks it with the official rules (EN 16931 and the
// FNFE-MPE BR-FR rules), so the page's examples are the measured ones.
//
// All names, addresses and numbers are made up. The SIRENs (123456782, 987654324, 111111118,
// 222222226, 333333334, 444444442) are patterned numbers with valid check digits, and the French
// VAT numbers are the ones those SIRENs give (key = (12 + 3 × (SIREN mod 97)) mod 97); DE136695976
// has valid check digits; the IBAN is a well-known French test IBAN. The VAT treatment of each case
// is the example's premise, not advice: whether autoliquidation, the franchise en base or an
// exemption applies to a real sale is for the seller and their expert-comptable.

const notes = {
  note_PMD: "Pénalités de retard : taux d'intérêt de la BCE majoré de 10 points.",
  note_PMT: "Indemnité forfaitaire pour frais de recouvrement : 40 euros.",
  note_AAB: "Pas d'escompte pour paiement anticipé.",
};

const seller = {
  name: "Exemple Conseil SAS", street: "8 rue de la Paix", postal_code: "75002", city: "Paris", country: "FR",
  vat_id: "FR44111111118", tax_number: "", company_id: "", legal_id: "111111118",
  endpoint_scheme: "0225", endpoint_id: "111111118",
  contact_name: "Claire Exemple", contact_phone: "+33 1 23 45 67 89", contact_email: "factures@exemple-conseil.example",
};
const buyer = {
  name: "Atelier Exemple SARL", street: "4 avenue de la République", postal_code: "75011", city: "Paris", country: "FR",
  vat_id: "FR14987654324", legal_id: "987654324", endpoint_scheme: "0225", endpoint_id: "987654324",
};
const payment = { iban: "FR7630006000011234567890189", bic: "", account_name: "Exemple Conseil SAS" };
const base = (fields = {}) => ({
  document_type: "invoice", buyer_reference: "", order_reference: "", despatch_reference: "", contract_reference: "", project_reference: "",
  original_invoice: "", original_invoice_date: "",
  prepaid: "0", terms: "Paiement à 30 jours", delivery_country: "", billing_mode: "S1", ...notes, ...fields,
});

/** key -> { label, seller, buyer, payment, fields, lines, adjustments }. Labels are the page's. */
export const FR_EXAMPLES = {
  services: {
    label: "Prestation de services à 20 %, TVA sur les débits",
    seller, buyer, payment,
    fields: base({ number: "F-2026-0101", order_reference: "BC-2026-77" }),
    vatOnDebits: true,
    sameDeliveryDate: true,
    lines: [
      { description: "Accompagnement comptable, novembre 2026", quantity: 1, unit: "MON", unit_price: 950, tax_percent: 20 },
      { description: "Formation à la facture électronique", quantity: 4, unit: "HUR", unit_price: 120, tax_percent: 20 },
    ],
    adjustments: [],
  },
  biens: {
    label: "Vente de biens à 20 % et 5,5 %, avec une remise",
    seller: { ...seller, name: "Librairie Exemple SARL", street: "3 place Bellecour", postal_code: "69002", city: "Lyon", vat_id: "FR46222222226", legal_id: "222222226", endpoint_id: "222222226", contact_email: "compta@librairie-exemple.example" },
    buyer, payment: { ...payment, account_name: "Librairie Exemple SARL" },
    fields: base({ number: "F-2026-0214", billing_mode: "B1" }),
    sameDeliveryDate: true,
    lines: [
      { description: "Livres (ouvrages techniques)", quantity: 12, unit: "C62", unit_price: 35, tax_percent: 5.5 },
      { description: "Fournitures de bureau", quantity: 1, unit: "SET", unit_price: 180, tax_percent: 20 },
    ],
    adjustments: [{ type: "allowance", reason: "Remise commerciale", amount: 18, tax_percent: 20 }],
  },
  micro: {
    label: "Micro-entrepreneur en franchise en base (art. 293 B du CGI)",
    seller: { ...seller, name: "Camille Martin EI", street: "12 rue des Lilas", postal_code: "69003", city: "Lyon", vat_id: "FR11123456782", legal_id: "123456782", endpoint_id: "123456782", contact_name: "", contact_phone: "", contact_email: "" },
    buyer, payment: { ...payment, account_name: "Camille Martin" },
    fields: base({ number: "F-2026-014" }),
    sameDeliveryDate: true,
    lines: [{ description: "Création d'un site vitrine", quantity: 1, unit: "C62", unit_price: 1200, tax_percent: 0, tax_category: "E", tax_reason: "TVA non applicable, art. 293 B du CGI" }],
    adjustments: [],
  },
  btp: {
    label: "Sous-traitance BTP en autoliquidation (art. 283, 2 nonies du CGI)",
    seller: { ...seller, name: "Exemple Électricité SARL", street: "21 rue des Artisans", postal_code: "33000", city: "Bordeaux", vat_id: "FR48333333334", legal_id: "333333334", endpoint_id: "333333334", contact_email: "factures@exemple-elec.example" },
    buyer: { ...buyer, name: "Bâtiment Exemple SAS", street: "10 quai des Chartrons", postal_code: "33000", city: "Bordeaux", vat_id: "FR50444444442", legal_id: "444444442", endpoint_id: "444444442" },
    payment: { ...payment, account_name: "Exemple Électricité SARL" },
    fields: base({ number: "F-2026-0330", project_reference: "Chantier 12 quai des Chartrons", billing_mode: "M1" }),
    sameDeliveryDate: true,
    lines: [
      { description: "Installation électrique, 2e étage", quantity: 32, unit: "HUR", unit_price: 55, tax_percent: 0, tax_category: "AE", tax_reason: "Autoliquidation, art. 283, 2 nonies du CGI" },
      { description: "Fournitures électriques", quantity: 1, unit: "SET", unit_price: 740, tax_percent: 0, tax_category: "AE", tax_reason: "Autoliquidation, art. 283, 2 nonies du CGI" },
    ],
    adjustments: [],
  },
  ue: {
    label: "Livraison intracommunautaire vers l'Allemagne",
    seller: { ...seller, name: "Librairie Exemple SARL", street: "3 place Bellecour", postal_code: "69002", city: "Lyon", vat_id: "FR46222222226", legal_id: "222222226", endpoint_id: "222222226", contact_email: "compta@librairie-exemple.example" },
    buyer: { name: "Kunde Beispiel GmbH", street: "Marktplatz 2", postal_code: "20095", city: "Hamburg", country: "DE", vat_id: "DE136695976", legal_id: "", endpoint_scheme: "EM", endpoint_id: "eingangsrechnung@kunde.example" },
    payment: { ...payment, account_name: "Librairie Exemple SARL" },
    fields: base({ number: "F-2026-0402", billing_mode: "B1", buyer_reference: "PO-5521" }),
    sameDeliveryDate: true,
    lines: [{ description: "Livres (ouvrages techniques)", quantity: 40, unit: "C62", unit_price: 32, tax_percent: 0, tax_category: "K", tax_reason: "Exonération de TVA, art. 262 ter I du CGI" }],
    adjustments: [],
  },
  avoir: {
    label: "Avoir sur une facture déjà émise",
    seller, buyer, payment,
    fields: base({ document_type: "credit_note", number: "AV-2026-003", original_invoice: "F-2026-0101", terms: "Montant porté au crédit de votre compte" }),
    sameDeliveryDate: true,
    originalDateFromIssue: true,
    lines: [{ description: "Formation à la facture électronique, une heure facturée en trop", quantity: 1, unit: "HUR", unit_price: 120, tax_percent: 20 }],
    adjustments: [],
  },
};

/** The example as a generate.mjs draft, dated `date` (YYYY-MM-DD): what the form would send. */
export function draftFor(key, date = "2026-11-02") {
  const ex = FR_EXAMPLES[key];
  const f = ex.fields;
  const party = (p) => {
    const out = { name: p.name, street: p.street, postal_code: p.postal_code, city: p.city, country: p.country, vat_id: p.vat_id, tax_number: p.tax_number, company_id: p.company_id, legal_id: p.legal_id };
    if (p.endpoint_id) out.endpoint = { scheme: p.endpoint_scheme, id: p.endpoint_id };
    if (p.contact_name || p.contact_phone || p.contact_email) out.contact = { name: p.contact_name, phone: p.contact_phone, email: p.contact_email };
    return out;
  };
  const adj = { allowances: [], charges: [] };
  for (const { type, ...rest } of ex.adjustments) (type === "allowance" ? adj.allowances : adj.charges).push(rest);
  const d = {
    document_type: f.document_type, number: f.number, issue_date: date, due_date: "", currency: "EUR",
    buyer_reference: f.buyer_reference, order_reference: f.order_reference, original_invoice: f.original_invoice,
    despatch_reference: f.despatch_reference, contract_reference: f.contract_reference, project_reference: f.project_reference,
    original_invoice_date: ex.originalDateFromIssue ? date : f.original_invoice_date,
    prepaid: f.prepaid, terms: f.terms, seller: party(ex.seller), buyer: party(ex.buyer),
    lines: ex.lines.map((l) => ({ quantity: 1, unit: "C62", tax_category: "", tax_reason: "", ...l })),
    delivery_date: ex.sameDeliveryDate ? date : "", period: { start: "", end: "" }, delivery_country: f.delivery_country,
    ...adj, payment: { ...ex.payment },
    // As create-form.mjs sends them for the France profile.
    billing_mode: f.billing_mode,
    notes: ["PMD", "PMT", "AAB"].map((subject) => ({ subject, text: f[`note_${subject}`] })),
  };
  if (ex.vatOnDebits) d.vat_on_debits = true;
  return d;
}
