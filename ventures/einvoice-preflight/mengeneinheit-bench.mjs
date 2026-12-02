// Mengeneinheit in der E-Rechnung: a cleaning-supplies wholesaler in Dortmund invoices a building
// cleaning firm in Essen for goods counted in pieces, cartons, pairs, rolls, litres and a pallet.
// The creator (generate.mjs) writes the XRechnung (UBL) from the units a person types ("Stück",
// "Karton", "Paar"), then one thing changes at a time: the unit code of one line, as an ERP export
// or a hand-edited file would write it. It measures what e-rechnung-mengeneinheit.html says: which
// units the official rules reject, which pass although they name another unit, and what this
// tool's own checks say.
//
//   node mengeneinheit-bench.mjs      # prints the table quoted on the page
//
// Two checks per file, both with the XRechnung profile, as in steuersaetze-bench.mjs:
//   built-in   the preflight's own rules.
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's specification identifier (BT-24). Runs only when slimdom and fontoxpath
//              are installed (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// What a code means is from UN/ECE Recommendations 20 (units) and 21 (packages), as the MIT npm
// package un-ece-recommendation 0.1.1 lists them (REC_20_3, REC_21_3) (PAL pascal, KTN kilotonne, FL flake ton,
// STK "stick, cigarette"); whether a code is accepted is BR-CL-23's list (unit-codes-data.mjs).
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

/** Six lines, one per unit, 0 to 5 (the page's order). Net 1,100.70, VAT 209.13 at 19 %. */
export function draft(units = {}) {
  const u = (i, typed) => (Object.hasOwn(units, i) ? units[i] : typed);
  return {
    number: "GH-2026-3307",
    issue_date: "2026-12-01",
    due_date: "2026-12-31",
    delivery_date: "2026-11-27",
    currency: "EUR",
    buyer_reference: "Lager Essen",
    order_reference: "Bestellung 8812",
    seller: {
      name: "Reinigungsbedarf Muster GmbH", street: "Hafenweg 12", postal_code: "44147", city: "Dortmund", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@reinigung-muster.example" },
      contact: { name: "Tim Muster", phone: "+49 231 123456", email: "rechnung@reinigung-muster.example" },
    },
    buyer: {
      name: "Gebäudereinigung West GmbH", street: "Kettwiger Straße 40", postal_code: "45127", city: "Essen", country: "DE",
      vat_id: "DE123456788",
      endpoint: { scheme: "EM", id: "eingangsrechnung@gr-west.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Wischmopp-Bezug 50 cm", quantity: 20, unit: u(0, "Stück"), unit_price: 6.5, tax_percent: 19 },
      { description: "Müllbeutel 120 l, 250 Stück je Karton", quantity: 8, unit: u(1, "Karton"), unit_price: 32.4, tax_percent: 19 },
      { description: "Nitril-Handschuhe Gr. L", quantity: 50, unit: u(2, "Paar"), unit_price: 0.89, tax_percent: 19 },
      { description: "Putztuchrolle 38 cm", quantity: 12, unit: u(3, "Rolle"), unit_price: 14.2, tax_percent: 19 },
      { description: "Unterhaltsreiniger", quantity: 60, unit: u(4, "Liter"), unit_price: 3.15, tax_percent: 19 },
      { description: "Toilettenpapier 3-lagig, Palette", quantity: 1, unit: u(5, "Palette"), unit_price: 307.6, tax_percent: 19 },
    ],
  };
}

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "xrechnung" });

// One line's unitCode attribute rewritten in the correct file (what an ERP export or a hand edit
// writes, and the creator will not).
const setUnit = (line, code) => (xml) => {
  const parts = xml.split("<cac:InvoiceLine>");
  const before = parts[line + 1];
  const after = before.replace(/unitCode="[^"]*"/, `unitCode="${code}"`);
  if (after === before) throw new Error(`no change: line ${line} -> ${code}`);
  parts[line + 1] = after;
  return parts.join("<cac:InvoiceLine>");
};

/** Each case: a label (German, the page's), and { units } typed into the creator or an XML { edit }. */
export const CASES = [
  ["richtig: Stück C62, Karton XCT, Paar PR, Rolle XRO, Liter LTR, Palette XPX", () => ({ units: {} })],
  ["Stück als H87 statt C62", () => ({ edit: setUnit(0, "H87") })],
  ["Stück als EA (each)", () => ({ edit: setUnit(0, "EA") })],
  ["Stück als „Stk“ wie auf Papier", () => ({ edit: setUnit(0, "Stk") })],
  ["Stück als STK", () => ({ edit: setUnit(0, "STK") })],
  ["Stück als PCE", () => ({ edit: setUnit(0, "PCE") })],
  ["Karton als CT", () => ({ edit: setUnit(1, "CT") })],
  ["Karton als KTN", () => ({ edit: setUnit(1, "KTN") })],
  ["Paar als PA", () => ({ edit: setUnit(2, "PA") })],
  ["Rolle als RO", () => ({ edit: setUnit(3, "RO") })],
  ["Liter klein geschrieben: ltr", () => ({ edit: setUnit(4, "ltr") })],
  ["Palette als PAL", () => ({ edit: setUnit(5, "PAL") })],
  ["Palette im Ersteller als „Pal“ eingegeben", () => ({ units: { 5: "Pal" } })],
  ["Einheit leer", () => ({ edit: setUnit(0, "") })],
];

function split(findings) {
  const blocking = findings.filter(isBlocking).map((f) => f.rule);
  const other = findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`);
  return { blocking: [...new Set(blocking)], other: [...new Set(other)] };
}

async function check(xml) {
  const profile = "xrechnung";
  const builtin = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile })).reports[0];
  const withOfficial = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile, schematron: true })).reports[0];
  const ran = withOfficial.schematron && withOfficial.schematron !== "unavailable";
  const builtinIds = new Set(builtin.errors.map((f) => f.rule));
  return {
    builtin: split(builtin.errors),
    official: ran ? split(withOfficial.errors.filter((f) => !builtinIds.has(f.rule) || f.source)) : null,
  };
}

/** For each case: whether the creator refused it (and why), and both checks on the file. */
export async function caseTable() {
  const base = gen(draft());
  if (!base.ok) throw new Error(`the creator refused the example draft: ${JSON.stringify(base.errors)}`);
  const rows = [];
  for (const [label, make] of CASES) {
    const c = make();
    if (c.edit) { const xml = c.edit(base.xml); rows.push({ label, refused: [], refusedText: [], edited: true, xml, result: await check(xml) }); continue; }
    const g = gen(draft(c.units));
    if (!g.ok) {
      rows.push({ label, refused: g.errors.map((e) => e.path ?? e.field ?? String(e)), refusedText: g.errors, xml: null, result: null });
      continue;
    }
    rows.push({ label, refused: [], refusedText: [], edited: false, xml: g.xml, result: await check(g.xml) });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("case | creator | built-in | official");
  for (const r of await caseTable()) {
    const why = r.refusedText.map((e) => e.message ?? "").join(" / ");
    console.log(`${r.label} | ${r.refused.length ? "refused " + [...new Set(r.refused)].join(", ") + " :: " + why : r.edited ? "edited" : "ok"} | ${r.result ? show(r.result.builtin) : "-"} | ${r.result ? show(r.result.official) : "-"}`);
  }
}
