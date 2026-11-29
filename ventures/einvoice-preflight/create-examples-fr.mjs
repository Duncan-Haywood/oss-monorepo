// Six French invoices as the creator's form fills them on creer-facture-factur-x.html ("Charger
// l'exemple"). creer-facture-factur-x-bench.mjs writes each one as CII, UBL and a Factur-X PDF with
// the France profile and checks it with the official rules (EN 16931 and the BR-FR rules of
// FNFE-MPE), so the page's examples are the measured ones.
//
// All names, addresses and numbers are made up. The SIRENs 123456782 and 987654324 and the VAT
// numbers they give (FR11123456782, FR14987654324) have valid check digits, as on
// facture-electronique-micro-entrepreneur.html; the Belgian enterprise number 0403170701 too
// (97 minus the first eight digits mod 97). The IBAN is the usual French test IBAN. The VAT
// treatment of each case is the example's premise, not advice: whether autoliquidation or the
// franchise en base applies to a real sale is for the seller and their accountant.

const NOTES = {
  note_PMD: "Pénalités de retard : taux d'intérêt de la BCE majoré de 10 points.",
  note_PMT: "Indemnité forfaitaire pour frais de recouvrement : 40 euros.",
  note_AAB: "Pas d'escompte pour paiement anticipé.",
};
const seller = {
  name: "Exemple Conseil SAS", street: "12 rue des Lilas", postal_code: "69003", city: "Lyon", country: "FR",
  vat_id: "FR11123456782", tax_number: "", company_id: "", legal_id: "123456782",
  endpoint_scheme: "0225", endpoint_id: "123456782",
  contact_name: "", contact_phone: "", contact_email: "",
};
const buyer = {
  name: "Atelier Exemple SARL", street: "4 avenue de la République", postal_code: "75011", city: "Paris", country: "FR",
  vat_id: "FR14987654324", legal_id: "987654324", endpoint_scheme: "0225", endpoint_id: "987654324",
};
const payment = { iban: "FR7630006000011234567890189", bic: "", account_name: "Exemple Conseil SAS" };
const base = (fields = {}) => ({
  document_type: "invoice", buyer_reference: "", order_reference: "", original_invoice: "", original_invoice_date: "",
  prepaid: "0", terms: "Paiement à 30 jours", delivery_country: "", billing_mode: "S1", ...NOTES,
  da_name: "", da_street: "", da_postal_code: "", da_city: "", da_country: "", ...fields,
});

/** key -> { label, seller, buyer, payment, fields, lines, adjustments }. Labels are the page's. */
export const FR_EXAMPLES = {
  services: {
    label: "Prestation de services, TVA à 20 %",
    seller, buyer, payment,
    fields: base({ number: "F-2026-001", order_reference: "BC-2026-118" }),
    sameDeliveryDate: true,
    lines: [{ description: "Accompagnement comptable, novembre 2026", quantity: 6, unit: "HUR", unit_price: 90, tax_percent: 20 }],
    adjustments: [{ type: "charge", reason: "Frais de déplacement", amount: 45, tax_percent: 20 }],
  },
  mixte: {
    label: "Biens et services, 20 % et 5,5 %, livrés à une autre adresse",
    seller, buyer, payment,
    fields: base({
      number: "F-2026-002", billing_mode: "M1",
      da_name: "Atelier Exemple, entrepôt", da_street: "8 rue du Port", da_postal_code: "13002", da_city: "Marseille", da_country: "FR",
    }),
    sameDeliveryDate: true,
    lines: [
      { description: "Journée de formation", quantity: 1, unit: "DAY", unit_price: 750, tax_percent: 20 },
      { description: "Livre « La facture électronique » (imprimé)", quantity: 12, unit: "C62", unit_price: 24, tax_percent: 5.5 },
    ],
    adjustments: [],
  },
  franchise: {
    label: "Micro-entrepreneur, franchise en base (art. 293 B du CGI)",
    seller: { ...seller, name: "Camille Martin EI" },
    buyer, payment: { ...payment, account_name: "Camille Martin" },
    fields: base({ number: "F-2026-014" }),
    sameDeliveryDate: true,
    lines: [{ description: "Création d'un site vitrine", quantity: 1, unit: "C62", unit_price: 1200, tax_percent: 0, tax_category: "E", tax_reason: "TVA non applicable, art. 293 B du CGI" }],
    adjustments: [],
  },
  btp: {
    label: "Sous-traitance dans le bâtiment, autoliquidation (art. 283-2 nonies du CGI)",
    seller: { ...seller, name: "Martin Électricité SARL" },
    buyer: { ...buyer, name: "Bâtiment Exemple SAS" },
    payment: { ...payment, account_name: "Martin Électricité SARL" },
    fields: base({ number: "F-2026-031", order_reference: "Chantier 8 rue du Port", billing_mode: "M1" }),
    sameDeliveryDate: true,
    lines: [
      { description: "Installation électrique, 2e étage", quantity: 32, unit: "HUR", unit_price: 58, tax_percent: 0, tax_category: "AE", tax_reason: "Autoliquidation, art. 283-2 nonies du CGI" },
      { description: "Fournitures électriques", quantity: 1, unit: "SET", unit_price: 740, tax_percent: 0, tax_category: "AE", tax_reason: "Autoliquidation, art. 283-2 nonies du CGI" },
    ],
    adjustments: [],
  },
  intracom: {
    label: "Livraison intracommunautaire vers la Belgique",
    seller, payment,
    buyer: { name: "Exemple Distribution SRL", street: "Rue de la Loi 16", postal_code: "1000", city: "Bruxelles", country: "BE", vat_id: "BE0403170701", legal_id: "", endpoint_scheme: "0208", endpoint_id: "0403170701" },
    fields: base({ number: "F-2026-040", billing_mode: "B1", order_reference: "PO-5521" }),
    sameDeliveryDate: true,
    lines: [{ description: "Commutateur réseau 24 ports", quantity: 4, unit: "C62", unit_price: 310, tax_percent: 0, tax_category: "K", tax_reason: "Exonération de TVA, art. 262 ter I du CGI" }],
    adjustments: [],
  },
  avoir: {
    label: "Avoir sur une facture déjà émise",
    seller, buyer, payment,
    fields: base({ document_type: "credit_note", number: "AV-2026-003", original_invoice: "F-2026-001", terms: "Montant déduit de votre prochaine facture" }),
    sameDeliveryDate: true,
    originalDateFromIssue: true,
    lines: [{ description: "Accompagnement comptable, heure facturée en trop", quantity: 1, unit: "HUR", unit_price: 90, tax_percent: 20 }],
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
    original_invoice_date: ex.originalDateFromIssue ? date : f.original_invoice_date,
    prepaid: f.prepaid, terms: f.terms, seller: party(ex.seller), buyer: party(ex.buyer),
    lines: ex.lines.map((l) => ({ quantity: 1, unit: "C62", tax_category: "", tax_reason: "", ...l })),
    delivery_date: ex.sameDeliveryDate ? date : "", period: { start: "", end: "" }, delivery_country: f.delivery_country,
    ...adj,
    // The France section of the form (create-form.mjs, draft()).
    billing_mode: f.billing_mode, notes: ["PMD", "PMT", "AAB"].map((subject) => ({ subject, text: f[`note_${subject}`] })),
  };
  const da = Object.fromEntries(["name", "street", "postal_code", "city", "country"].map((k) => [k, f[`da_${k}`]]));
  if (Object.values(da).some(Boolean)) d.delivery_address = da;
  d.payment = { ...ex.payment };
  return d;
}
