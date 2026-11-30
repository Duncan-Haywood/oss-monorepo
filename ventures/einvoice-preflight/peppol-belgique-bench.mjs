// The French-language Belgian page's measurement (facture-peppol-belgique.html): a Peppol BIS
// invoice between two Walloon companies, checked with one common mistake at a time, including the
// Belgian structured communication (+++123/4567/89002+++) that a Peppol rule never looks at.
//
//   node peppol-belgique-bench.mjs          # prints the table quoted on the page
//
// Same method as belgium-peppol-bench.mjs (the Dutch page): the creator (generate.mjs) writes
// Peppol BIS Billing 3.0 UBL with the enterprise number (BCE/KBO, scheme 0208) as Peppol address;
// each file goes through the built-in rules and, when slimdom and fontoxpath are installed, the
// official EN 16931 and Peppol BIS 3.0.22 / 3.1.0 Schematron. The enterprise numbers and the IBAN
// are made-up examples with valid check digits, not meant to name any real company or account.
// An observation about generated files, not a legal validity claim and not a bank lookup.
import { pathToFileURL } from "node:url";
import { mistakeTable } from "./belgium-peppol-bench.mjs";

/** The base draft: a Namur seller invoicing a Liège buyer, 21% and 6% VAT, paid by structured communication. */
export function draft() {
  return {
    number: "F-2026-0117",
    issue_date: "2026-11-24",
    due_date: "2026-12-24",
    delivery_date: "2026-11-21",
    currency: "EUR",
    buyer_reference: "BC-2026-305",
    seller: {
      name: "Exemple Chauffage SRL", street: "Rue de Fer 12", postal_code: "5000", city: "Namur", country: "BE",
      vat_id: "BE0123456749",
      endpoint: { scheme: "0208", id: "0123456749" },
      contact: { name: "Julie Lambert", email: "factures@exemple.example" },
    },
    buyer: {
      name: "Client Logistique SA", street: "Place Saint-Lambert 3", postal_code: "4000", city: "Liège", country: "BE",
      vat_id: "BE0765432146",
      endpoint: { scheme: "0208", id: "0765432146" },
    },
    payment: { iban: "BE71096123456769", means: "30", reference: "+++123/4567/89002+++" },
    lines: [
      { description: "Entretien chaudière", quantity: 3, unit: "hours", unit_price: 70, tax_percent: 21 },
      { description: "Rénovation logement (plus de 10 ans)", quantity: 1, unit: "pieces", unit_price: 1500, tax_percent: 6 },
    ],
  };
}

/** One mistake at a time. Labels are the page's (French). */
export const MISTAKES = [
  ["aucune erreur", () => {}],
  ["adresse du client avec BE devant (BE0765432146)", (d) => { d.buyer.endpoint.id = "BE0765432146"; }],
  ["adresse avec des points (0765.432.146)", (d) => { d.buyer.endpoint.id = "0765.432.146"; }],
  ["adresse sans le zéro initial (765432146)", (d) => { d.buyer.endpoint.id = "765432146"; }],
  ["faute de frappe dans l'adresse (0765432164)", (d) => { d.buyer.endpoint.id = "0765432164"; }],
  ["numéro de TVA du client avec la même faute (BE0765432164)", (d) => { d.buyer.vat_id = "BE0765432164"; }],
  ["ni référence acheteur ni bon de commande", (d) => { delete d.buyer_reference; }],
  ["communication structurée avec une faute de frappe (+++123/4567/89020+++)", (d) => { d.payment.reference = "+++123/4567/89020+++"; }],
  ["communication structurée à onze chiffres (+++123/4567/8900+++)", (d) => { d.payment.reference = "+++123/4567/8900+++"; }],
  ["IBAN avec une faute de frappe (BE71096123456768)", (d) => { d.payment.iban = "BE71096123456768"; }],
];

export function frenchTable() {
  return mistakeTable(MISTAKES, draft);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking.map((r) => `${r} (blocks)`), ...c.other].join(", ") || "aucun" : "n/a");
  console.log("erreur | built-in | official 3.0.22 | official 3.1.0");
  for (const r of await frenchTable()) {
    if (r.refused) console.log(`${r.label} | creator refused: ${r.refused.join("; ")}`);
    else console.log(`${r.label} | ${show(r.builtin)} | ${show(r.official)} | ${show(r.next)}`);
  }
}
