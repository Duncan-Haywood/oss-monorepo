/**
 * Certificate of conformance (C of C) for a machine shop's shipment: the form, the review a buyer's
 * receiving inspector would do, and the printable document.
 *
 * Nothing is claimed for the shop. The certificate prints the statement the user picks over a
 * signature line for a person in the shop:
 *   - "shop": the statement Job Shop Quote prints on its certificate
 *     (apps/jobshop-quote/src/shared/shipment.ts, CONFORMANCE_STATEMENT; coc.test.mjs reads that
 *     file so the two cannot drift);
 *   - "far": the wording FAR 52.246-15(d) prescribes, word for word, its blanks filled from the
 *     form (fixtures/coc/far-52.246-15.dita.txt is GSA's published source of the clause; coc.test.mjs
 *     finds every fixed fragment below in it). The clause applies only when the contract carries it
 *     and the CAO has authorized it in writing, and the page says so;
 *   - "custom": the wording the customer's purchase order asks for, pasted by the user.
 *
 * Heat and lot numbers, material, outside processes and quantities are the user's input; a blank
 * heat or lot prints as a line to write on, a missing revision as "not given", never guessed.
 */

const str = (v) => String(v ?? "").trim();

/** Job Shop Quote's statement (apps/jobshop-quote/src/shared/shipment.ts). */
export const SHOP_STATEMENT =
  "We certify that the parts listed above were manufactured and inspected in accordance with the " +
  "purchase order and the drawings and specifications at the revisions shown, and that they " +
  "conform to those requirements.";

/** The fixed words of FAR 52.246-15(d), in order, between its five blanks. */
export const FAR_FRAGMENTS = [
  "I certify that on ",
  ", the ",
  " furnished the supplies or services called for by Contract No.",
  " via ",
  " on ",
  " in accordance with all applicable requirements. I further certify that the supplies or services are of the quality specified and conform in all respects with the contract requirements, including specifications, drawings, preservation, packaging, packing, marking requirements, and physical item identification (part number), and are in the quantity shown on this or on the attached acceptance document.",
];

/** Sentences of FAR 52.246-15 the page quotes (coc.test.mjs finds each in the fixture). */
export const FAR_QUOTES = {
  a1: "When authorized in writing by the cognizant Contract Administration Office (CAO), the Contractor shall ship with a Certificate of Conformance any supplies for which the contract would otherwise require inspection at source.",
  a2: "In no case shall the Government’s right to inspect supplies under the inspection provisions of this contract be prejudiced.",
  a3: "Shipments of such supplies will not be made under this contract until use of the Certificate of Conformance has been authorized in writing by the CAO, or inspection and acceptance have occurred.",
  c1: "The Government has the right to reject defective supplies or services within a reasonable time after delivery by written notification to the Contractor.",
};

export const HEAD_FIELDS = [
  { key: "shopName", label: "Your shop" },
  { key: "shopAddress", label: "Shop address", long: true },
  { key: "shopContact", label: "Phone or email" },
  { key: "customer", label: "Customer" },
  { key: "poNumber", label: "Customer PO number" },
  { key: "contractNumber", label: "Prime or government contract number (if on the PO)" },
  { key: "certNumber", label: "Certificate number" },
  { key: "shipDate", label: "Ship date", type: "date" },
  { key: "shippingDoc", label: "Packing slip or bill of lading number" },
  { key: "carrier", label: "Carrier" },
  { key: "statement", label: "Statement" },
  { key: "customStatement", label: "The PO's own wording", long: true },
  { key: "signerName", label: "Signed by (name)" },
  { key: "signerTitle", label: "Title" },
  { key: "notes", label: "Notes", long: true },
];

export const LINE_FIELDS = [
  { key: "partNumber", label: "Part number" },
  { key: "revision", label: "Revision" },
  { key: "description", label: "Description" },
  { key: "qtyOrdered", label: "Qty ordered", type: "number" },
  { key: "qtyShipped", label: "Qty shipped", type: "number" },
  { key: "material", label: "Material and spec" },
  { key: "heatLot", label: "Heat or lot number" },
  { key: "processes", label: "Outside processes (process, supplier, cert no.)" },
  { key: "docs", label: "Certs attached (mill test report, plating cert, FAI)" },
];

export const STATEMENTS = ["shop", "far", "custom"];

export function normalise(d = {}) {
  const out = {};
  for (const f of HEAD_FIELDS) out[f.key] = str(d[f.key]);
  if (!STATEMENTS.includes(out.statement)) out.statement = "shop";
  out.lines = (Array.isArray(d.lines) ? d.lines : [])
    .map((l) => Object.fromEntries(LINE_FIELDS.map((f) => [f.key, str(l?.[f.key])])))
    .filter((l) => LINE_FIELDS.some((f) => l[f.key] !== ""));
  return out;
}

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const qty = (s) => (/^\d+$/.test(s) ? Number(s) : null);

/** Statement text with its blanks filled. A blank left empty prints as a line to write on. */
export function statementText(d) {
  const n = normalise(d);
  if (n.statement === "custom") return n.customStatement;
  if (n.statement === "shop") return SHOP_STATEMENT;
  const blank = (v) => v || "________";
  const fills = [blank(n.shipDate), blank(n.shopName), ` ${blank(n.contractNumber || n.poNumber)}`, blank(n.carrier), blank(n.shippingDoc)];
  return FAR_FRAGMENTS.map((f, i) => f + (fills[i] ?? "")).join("");
}

/**
 * What a receiving inspector or the buyer's quality team would send back. Each finding has a
 * level ("fix": the certificate is wrong or unusable as it stands; "check": worth a look) and
 * the line it concerns (null for the header).
 */
export function reviewCoc(d, today = new Date().toISOString().slice(0, 10)) {
  const n = normalise(d);
  const out = [];
  const add = (level, line, text) => out.push({ level, line, text });
  if (!n.shopName) add("fix", null, "No shop name: the certificate has to say who is certifying.");
  if (!n.customer) add("check", null, "No customer named.");
  if (!n.poNumber) add("fix", null, "No PO number: receiving matches the certificate to the order by it.");
  if (!n.shipDate) add("fix", null, "No ship date.");
  else if (!isDate(n.shipDate)) add("fix", null, `Ship date "${n.shipDate}" is not a date (YYYY-MM-DD).`);
  else if (n.shipDate > today) add("check", null, `Ship date ${n.shipDate} is after today: sign the certificate when the parts ship, not before.`);
  if (!n.signerName) add("fix", null, "No signer: a person in the shop who can vouch for the parts signs it, usually quality or the owner.");
  else if (!n.signerTitle) add("check", null, "Signer has no title.");
  if (n.statement === "custom" && !n.customStatement) add("fix", null, "You picked the PO's own wording but pasted none.");
  if (n.statement === "far") {
    if (!n.contractNumber && !n.poNumber) add("fix", null, "FAR 52.246-15 wording needs the contract number.");
    if (!n.carrier) add("fix", null, "FAR 52.246-15 wording names the carrier: fill it in.");
    if (!n.shippingDoc) add("fix", null, "FAR 52.246-15 wording names the bill of lading or shipping document: fill it in.");
    add("check", null, "FAR 52.246-15 lets you ship on a certificate only where the contract carries the clause and the CAO has authorized it in writing; keep that authorization with the job.");
  }
  if (!n.lines.length) add("fix", null, "No parts listed.");
  const seen = new Map();
  n.lines.forEach((l, i) => {
    const at = i + 1;
    const name = l.partNumber || `line ${at}`;
    if (!l.partNumber) add("fix", at, `Line ${at} has no part number.`);
    if (!l.revision) add("fix", at, `${name}: no revision. The certificate says the parts conform to a drawing; it has to say which revision.`);
    const key = `${l.partNumber}\u0000${l.revision}`;
    if (l.partNumber && seen.has(key)) add("check", at, `${name} rev ${l.revision || "?"} is listed twice (lines ${seen.get(key)} and ${at}); one line per part and lot reads better, unless the lots differ.`);
    else seen.set(key, at);
    const ord = qty(l.qtyOrdered);
    const shp = qty(l.qtyShipped);
    if (l.qtyShipped === "") add("fix", at, `${name}: no quantity shipped.`);
    else if (shp === null || shp === 0) add("fix", at, `${name}: quantity shipped "${l.qtyShipped}" is not a whole number of parts.`);
    if (l.qtyOrdered !== "" && (ord === null || ord === 0)) add("fix", at, `${name}: quantity ordered "${l.qtyOrdered}" is not a whole number of parts.`);
    if (ord && shp && shp > ord) add("check", at, `${name}: shipping ${shp} against ${ord} ordered. Many POs refuse overshipment; check the PO allows it.`);
    if (ord && shp && shp < ord) add("check", at, `${name}: partial shipment (${shp} of ${ord}); the certificate and packing slip will say so.`);
    if (!l.material) add("fix", at, `${name}: no material. Name the alloy, temper and spec as the drawing calls it out.`);
    if (!l.heatLot) add("check", at, `${name}: no heat or lot number; it prints as a line to write on. Traceable work needs the heat on the certificate and the mill test report with it.`);
    if (l.processes && !/\d/.test(l.processes)) add("check", at, `${name}: outside process "${l.processes}" has no cert or lot number; buyers usually want the plating or heat-treat house's cert referenced.`);
    if (l.heatLot && !/\b(mill|mtr|material cert)/i.test(l.docs)) add("check", at, `${name}: a heat number with no mill test report listed under certs attached.`);
  });
  return out;
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const br = (s) => esc(s).replace(/\r?\n/g, "<br>");

/** A standalone, escaped HTML certificate (print it to PDF). */
export function cocToHtml(d) {
  const n = normalise(d);
  const write = "______________";
  const rows = n.lines.map((l) => {
    const part = [l.partNumber, l.description].filter(Boolean).map(esc).join("<br>");
    const shipped = l.qtyShipped + (qty(l.qtyOrdered) && qty(l.qtyShipped) && qty(l.qtyShipped) < qty(l.qtyOrdered) ? ` of ${l.qtyOrdered} (partial)` : "");
    return `<tr><td>${part}</td><td>${esc(l.revision || "not given")}</td><td class="n">${esc(shipped)}</td><td>${esc(l.material)}</td><td>${esc(l.heatLot || write)}</td><td>${esc(l.processes || "None")}</td><td>${esc(l.docs)}</td></tr>`;
  }).join("\n");
  const head = [
    ["Customer", n.customer], ["PO", n.poNumber], ["Contract", n.contractNumber], ["Certificate no.", n.certNumber],
    ["Ship date", n.shipDate], ["Packing slip / B/L", n.shippingDoc], ["Carrier", n.carrier],
  ].filter(([, v]) => v).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Certificate of conformance${n.poNumber ? ` - PO ${esc(n.poNumber)}` : ""}</title>
<style>body{font:11pt system-ui,sans-serif;margin:2em;color:#111}h1{font-size:16pt;margin:.2em 0 1em}table{border-collapse:collapse;width:100%;margin:.6em 0}th,td{border:1px solid #999;padding:4px 6px;text-align:left;vertical-align:top}td.n{text-align:right}.meta th{width:12em;background:#f3f3f3}.sig td{border:none;padding:1.4em 6px 0}.line{border-bottom:1px solid #111;display:inline-block;min-width:16em}</style>
</head><body>
<p><strong>${esc(n.shopName)}</strong>${n.shopAddress ? `<br>${br(n.shopAddress)}` : ""}${n.shopContact ? `<br>${esc(n.shopContact)}` : ""}</p>
<h1>Certificate of conformance</h1>
<table class="meta">${head}</table>
<table><thead><tr><th>Part</th><th>Rev</th><th>Qty shipped</th><th>Material</th><th>Heat / lot</th><th>Outside processes</th><th>Certs attached</th></tr></thead>
<tbody>
${rows}
</tbody></table>
<p>${br(statementText(n))}</p>
${n.notes ? `<p>${br(n.notes)}</p>` : ""}
<table class="sig"><tr><td>Signature: <span class="line"></span></td><td>Date: <span class="line">${esc(n.shipDate)}</span></td></tr>
<tr><td>Name: <span class="line">${esc(n.signerName)}</span></td><td>Title: <span class="line">${esc(n.signerTitle)}</span></td></tr></table>
</body></html>
`;
}

/** Invented example, labelled as such on the page. */
export const EXAMPLE = {
  shopName: "Example Machine Co. (invented)",
  shopAddress: "100 Example Rd\nSpringfield, ST 00000",
  shopContact: "quality@example.com",
  customer: "Example Aero Systems (invented)",
  poNumber: "PO-000123",
  certNumber: "COC-0001",
  shipDate: "",
  shippingDoc: "PS-0001",
  carrier: "Customer pickup",
  statement: "shop",
  signerName: "A. Example",
  signerTitle: "Quality Manager",
  lines: [
    { partNumber: "EX-1001", revision: "C", description: "Bracket", qtyOrdered: "50", qtyShipped: "50", material: "6061-T6 aluminum, AMS-QQ-A-200/8", heatLot: "H-EXAMPLE-1", processes: "Anodize Type II black, Example Finishing, cert 0000", docs: "Mill test report, anodize cert" },
    { partNumber: "EX-1002", revision: "", description: "Spacer", qtyOrdered: "200", qtyShipped: "120", material: "303 stainless", heatLot: "", processes: "Passivate", docs: "" },
  ],
};
