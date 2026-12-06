// The e-invoice creator's form logic for the paid edition's create.html. Ported 2026-11-30 from the
// free edition's create-form.mjs (ventures/einvoice-preflight, the French and German pages share it
// there) with one addition: a discount column on each line, written as a line allowance (EN 16931
// BG-27), which only the paid generate.mjs takes. Until 2026-11-30 this was create.html's inline script.
//
// The Factur-X writer and the preflight (about 800 kB compressed together) load on first use: the form
// and its live totals need only generate.mjs. Any press, focus or key on the page starts the fetch.
import { generateInvoice } from "./generate.mjs";
import { recordUsage, readOptOut, writeOptOut, usageStorage } from "./usage.mjs";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** The English page's strings. A page overrides any of them. */
export const EN = {
  locale: "en",
  units: [["C62", "piece"], ["HUR", "hour"], ["MTK", "m²"], ["MTR", "metre"], ["MTQ", "m³"], ["LS", "lump sum"], ["DAY", "day"], ["MON", "month"], ["KGM", "kg"], ["TNE", "tonne"], ["LTR", "litre"], ["SET", "set"]],
  line: { description: "Description", quantity: "Quantity", unit: "Unit", unitPrice: "Unit price (net)", discountPercent: "Line discount percent", discountReason: "Line discount reason", discountDefault: "Discount", vatPercent: "VAT percent", vatCategory: "VAT category", reason: "Exemption reason", reasonPlaceholder: "if 0% exempt", kpd: "KPD 2025 class (Croatia)", hrLabel: "Croatian out-of-scope label", remove: "Remove line" },
  adjustment: { type: "Allowance or charge", charge: "charge", allowance: "allowance", reason: "Reason", reasonPlaceholder: "Delivery", amount: "Amount (net)", remove: "Remove allowance or charge" },
  none: "none", auto: "auto",
  totals: { net: "Net of lines", allowances: "Allowances", charges: "Charges", tax: "VAT", gross: "Gross", due: "Amount due" },
  loadFailed: "The PDF writer and preflight did not load. Check your connection and try again.",
  facturxProfile: "<b>Factur-X takes the XRechnung, EN 16931 or France profile.</b> Peppol BIS travels as XML over the Peppol network, not as a PDF: pick UBL or CII for it.",
  pdfFailed: (m) => `Could not build the PDF: ${esc(m)}`,
  notCreated: "Not created yet — fix these first:",
  created: "E-invoice created.",
  profileExpects: "Your chosen profile also expects:",
  preflightFound: (n) => `Preflight found ${n} issue(s) in the generated file:`,
  preflightNone: "Preflight: no findings.",
  pdfNote: (file) => `The PDF is PDF/A-3b with the CII XML embedded as ${esc(file)}; the XML is shown below. Writer output checked with veraPDF; the printed page is drawn from the same data.`,
  caveat: "Preflight is a shape and arithmetic check, not a full schema or Schematron validation. Run it through your network's validator (e.g. the KoSIT validator for XRechnung) before sending.",
  downloadPdf: "Download PDF", downloadXml: "Download XML",
  /** The generator's messages (generate.mjs) as shown; the English page shows them as they are. */
  message: (m) => m,
  /** A message's field path as shown. */
  path: (p) => p,
  /** Which example "Load example" fills in; returns a key of `examples`. */
  pickExample: (profile) => (profile === "hr" || profile === "france" ? profile : "default"),
};

/**
 * The page's examples as data: `set` and lines/adjustments. `fields` are element ids; `seller`,
 * `buyer` and `payment` fill the [data-k] inputs; `sameDeliveryDate` copies the issue date.
 */
export const EN_EXAMPLES = {
  default: {
    seller: { name: "Muster Software GmbH", street: "Hauptstrasse 1", postal_code: "10115", city: "Berlin", country: "DE", vat_id: "DE136695976", endpoint_scheme: "EM", endpoint_id: "billing@muster.example", contact_name: "Erika Muster", contact_phone: "+49 30 123456", contact_email: "billing@muster.example" },
    buyer: { name: "Kunde AG", street: "Marktplatz 2", postal_code: "20095", city: "Hamburg", country: "DE", endpoint_scheme: "EM", endpoint_id: "ap@kunde.example" },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001", account_name: "Muster Software GmbH" },
    fields: { buyer_reference: "04011000-12345-03", terms: "Payable within 30 days without deduction" },
    sameDeliveryDate: true,
    lines: [
      { description: "Consulting", quantity: 2, unit: "HUR", unit_price: 100, tax_percent: 19 },
      { description: "Printed handbook", quantity: 3, unit: "C62", unit_price: 50, discount_percent: 10, discount_reason: "Volume discount", tax_percent: 7 },
    ],
    adjustments: [{ type: "charge", reason: "Shipping", amount: 4.9, tax_percent: 7 }],
  },
  // Made-up companies and operator; the OIB check digits are valid. The third line is exempt,
  // so the file carries the HR extension.
  hr: {
    seller: { name: "Primjer Usluge d.o.o.", street: "Ilica 1", postal_code: "10000", city: "Zagreb", country: "HR", vat_id: "HR12345678903", endpoint_scheme: "", endpoint_id: "" },
    buyer: { name: "Kupac Primjer d.d.", street: "Riva 5", postal_code: "21000", city: "Split", country: "HR", vat_id: "HR98765432106", endpoint_scheme: "", endpoint_id: "" },
    payment: { iban: "HR1210010051863000160", bic: "", account_name: "Primjer Usluge d.o.o." },
    fields: { currency: "EUR", number: "42-1-1", buyer_reference: "", issue_time: "09:30:00", process: "P1", operator_name: "Ana Operater", operator_oib: "55556666775" },
    dueInDays: 30,
    lines: [
      { description: "IT podrška", quantity: 2, unit: "HUR", unit_price: 100, tax_percent: 25, kpd: "62.20.30" },
      { description: "Priručnik (tiskani)", quantity: 3, unit: "C62", unit_price: 20, tax_percent: 5, kpd: "58.11.11" },
      { description: "Tečaj", quantity: 1, unit: "C62", unit_price: 150, tax_percent: 0, tax_category: "E", tax_reason: "Oslobođeno PDV-a prema čl. 39. Zakona o PDV-u", kpd: "85.59.09" },
    ],
    // A refundable deposit on the printed handbooks' packaging: outside the VAT base (HR:POVNAK).
    adjustments: [{ type: "charge", reason: "Povratna naknada", amount: 0.3, tax_percent: 0, hr_label: "POVNAK" }],
  },
  // A micro-entrepreneur under the franchise en base (art. 293 B du CGI), made-up names; the SIRENs
  // and the VAT numbers they give have valid check digits (micro-entrepreneur-bench.mjs).
  france: {
    seller: { name: "Camille Martin EI", street: "12 rue des Lilas", postal_code: "69003", city: "Lyon", country: "FR", vat_id: "FR11123456782", tax_number: "", company_id: "", legal_id: "123456782", endpoint_scheme: "0225", endpoint_id: "123456782", contact_name: "", contact_phone: "", contact_email: "" },
    buyer: { name: "Atelier Exemple SARL", street: "4 avenue de la République", postal_code: "75011", city: "Paris", country: "FR", vat_id: "FR14987654324", legal_id: "987654324", endpoint_scheme: "0225", endpoint_id: "987654324" },
    payment: { iban: "FR7630006000011234567890189", bic: "", account_name: "Camille Martin" },
    fields: { currency: "EUR", number: "F-2026-014", buyer_reference: "", terms: "Paiement à 30 jours", billing_mode: "S1" },
    sameDeliveryDate: true,
    lines: [{ description: "Création d'un site vitrine", quantity: 1, unit: "C62", unit_price: 1200, tax_percent: 0, tax_category: "E", tax_reason: "TVA non applicable, art. 293 B du CGI" }],
    adjustments: [],
  },
};

/**
 * One table row's values as generate.mjs takes a line: an empty or zero discount adds nothing; any
 * other value, a bad one included, goes to the engine, which explains it (percent above 0, at most 100).
 */
export function lineDraft(row, defaultReason = EN.line.discountDefault) {
  const { discount_percent: percent = "", discount_reason: reason = "", ...line } = row;
  const p = String(percent).trim();
  if (p !== "" && Number(p) !== 0) line.allowances = [{ reason: String(reason).trim() || defaultReason, percent: p }];
  return line;
}

/** Wires the form on the page. `t` overrides EN; `examples` replaces EN_EXAMPLES. */
export function initCreator(t = {}, examples = EN_EXAMPLES) {
  t = { ...EN, ...t, line: { ...EN.line, ...t.line }, adjustment: { ...EN.adjustment, ...t.adjustment }, totals: { ...EN.totals, ...t.totals } };
  let generateFacturX, FACTURX_PROFILES, preflightDocuments, buildJsonReport, heavyLoad = null;
  const loadHeavy = () => (heavyLoad ||= Promise.all([import("./facturx-pdf.mjs"), import("./report.mjs")])
    .then(([fx, rep]) => { ({ generateFacturX, FACTURX_PROFILES } = fx); ({ preflightDocuments, buildJsonReport } = rep); })
    .catch((e) => { heavyLoad = null; throw e; }));
  for (const ev of ["pointerdown", "focusin", "keydown"]) document.addEventListener(ev, () => loadHeavy().catch(() => {}), { once: true, passive: true });

  const $ = (id) => document.getElementById(id);
  const optedOut = () => $("usageOptOut").checked;
  const safe = (fn) => { try { fn(); } catch {} };
  let lastXml = "", lastName = "invoice.xml";

  function party(id) {
    const v = {}; document.querySelectorAll(`#${id} [data-k]`).forEach((el) => { v[el.dataset.k] = el.value.trim(); });
    const p = { name: v.name, street: v.street, postal_code: v.postal_code, city: v.city, country: v.country, vat_id: v.vat_id, tax_number: v.tax_number, company_id: v.company_id, legal_id: v.legal_id };
    if (v.endpoint_id) p.endpoint = { scheme: v.endpoint_scheme, id: v.endpoint_id };
    if (v.contact_name || v.contact_phone || v.contact_email) p.contact = { name: v.contact_name, phone: v.contact_phone, email: v.contact_email };
    return p;
  }
  const categories = `<option value="">${esc(t.auto)}</option><option>S</option><option>Z</option><option>E</option><option>AE</option><option>K</option><option>G</option><option>O</option>`;
  const hrLabels = `<option value="">${esc(t.none)}</option><option>POVNAK</option><option>PP</option><option>PPMV</option><option>N</option>`;
  function fill(tr, values) {
    for (const [k, v] of Object.entries(values)) { const el = tr.querySelector(`[data-f="${k}"]`); if (el) el.value = v; }
    tr.querySelector("button").onclick = () => { tr.remove(); showTotals(); };
    tr.addEventListener("input", showTotals);
  }
  function lineRow(l = {}) {
    const L = t.line, tr = document.createElement("tr");
    tr.innerHTML = `<td><input data-f="description" aria-label="${esc(L.description)}" value=""></td><td><input data-f="quantity" aria-label="${esc(L.quantity)}" type="number" step="any" value="1" style="width:5em"></td>
      <td><select data-f="unit" aria-label="${esc(L.unit)}">${t.units.map(([code, name]) => `<option value="${code}">${esc(name)}</option>`).join("")}</select></td>
      <td><input data-f="unit_price" aria-label="${esc(L.unitPrice)}" type="number" step="any" style="width:7em"></td>
      <td><input data-f="discount_percent" aria-label="${esc(L.discountPercent)}" type="number" step="any" min="0" max="100" style="width:4.5em"></td><td><input data-f="discount_reason" aria-label="${esc(L.discountReason)}" placeholder="${esc(L.discountDefault)}" style="width:7em"></td><td><input data-f="tax_percent" aria-label="${esc(L.vatPercent)}" type="number" step="any" value="19" style="width:4.5em"></td>
      <td><select data-f="tax_category" aria-label="${esc(L.vatCategory)}">${categories}</select></td>
      <td><input data-f="tax_reason" aria-label="${esc(L.reason)}" placeholder="${esc(L.reasonPlaceholder)}"></td><td><input data-f="kpd" aria-label="${esc(L.kpd)}" placeholder="62.20.30" style="width:6.5em"></td><td><select data-f="hr_label" aria-label="${esc(L.hrLabel)}">${hrLabels}</select></td><td><button type="button" class="secondary" aria-label="${esc(L.remove)}">×</button></td>`;
    fill(tr, l);
    $("lines").appendChild(tr);
  }
  function adjustmentRow(a = {}) {
    const A = t.adjustment, L = t.line, tr = document.createElement("tr");
    tr.innerHTML = `<td><select data-f="type" aria-label="${esc(A.type)}"><option value="charge">${esc(A.charge)}</option><option value="allowance">${esc(A.allowance)}</option></select></td>
      <td><input data-f="reason" aria-label="${esc(A.reason)}" placeholder="${esc(A.reasonPlaceholder)}"></td><td><input data-f="amount" aria-label="${esc(A.amount)}" type="number" step="any" min="0" style="width:7em"></td>
      <td><input data-f="tax_percent" aria-label="${esc(L.vatPercent)}" type="number" step="any" value="19" style="width:4.5em"></td>
      <td><select data-f="tax_category" aria-label="${esc(L.vatCategory)}">${categories}</select></td>
      <td><input data-f="tax_reason" aria-label="${esc(L.reason)}" placeholder="${esc(L.reasonPlaceholder)}"></td><td><select data-f="hr_label" aria-label="${esc(L.hrLabel)}">${hrLabels}</select></td><td><button type="button" class="secondary" aria-label="${esc(A.remove)}">×</button></td>`;
    fill(tr, a);
    $("adjustments").appendChild(tr);
  }
  function adjustments() {
    const out = { allowances: [], charges: [] };
    for (const tr of $("adjustments").children) {
      const o = {}; tr.querySelectorAll("[data-f]").forEach((el) => { o[el.dataset.f] = el.value; });
      const { type, ...rest } = o;
      (type === "allowance" ? out.allowances : out.charges).push(rest);
    }
    return out;
  }
  /** A line's discount columns become one line allowance by percent (BT-138), reason defaulted. */
  function lines() {
    return [...$("lines").children].map((tr) => {
      const o = {}; tr.querySelectorAll("[data-f]").forEach((el) => { o[el.dataset.f] = el.value; });
      return lineDraft(o, t.line.discountDefault);
    });
  }
  function draft() {
    const g = (id) => ($(id) ? $(id).value.trim() : "");
    const d = {
      document_type: g("document_type"), number: g("number"), issue_date: g("issue_date"), due_date: g("due_date"), currency: g("currency"),
      buyer_reference: g("buyer_reference"), order_reference: g("order_reference"), original_invoice: g("original_invoice"),
      despatch_reference: g("despatch_reference"), contract_reference: g("contract_reference"), project_reference: g("project_reference"),
      prepaid: g("prepaid") || 0, terms: g("terms"), seller: party("seller"), buyer: party("buyer"), lines: lines(),
      delivery_date: g("delivery_date"), period: { start: g("period_start"), end: g("period_end") },
      original_invoice_date: g("original_invoice_date"), delivery_country: g("delivery_country"),
      ...adjustments(),
    };
    // A numeric type (326, 875, 876, 877) is an invoice with that type code (BT-3).
    if (/^\d+$/.test(d.document_type)) Object.assign(d, { type_code: d.document_type, document_type: "invoice" });
    const preceding = g("preceding_invoices");
    if (preceding) d.preceding_invoices = preceding.split(/\s*[;,]\s*/).filter(Boolean).map((number) => ({ number }));
    if ($("profile").value === "hr") Object.assign(d, { issue_time: g("issue_time"), process: g("process"), operator: { name: g("operator_name"), oib: g("operator_oib") } });
    if ($("profile").value === "france") {
      Object.assign(d, { billing_mode: g("billing_mode"), notes: ["PMD", "PMT", "AAB"].map((subject) => ({ subject, text: g(`note_${subject}`) })) });
      if ($("vat_on_debits").checked) d.vat_on_debits = true;
      const da = Object.fromEntries(["name", "street", "postal_code", "city", "country"].map((k) => [k, g(`da_${k}`)]));
      if (Object.values(da).some(Boolean)) d.delivery_address = da;
    }
    const pay = {}; document.querySelectorAll("#payment [data-k]").forEach((el) => { pay[el.dataset.k] = el.value.trim(); });
    d.payment = pay;
    return d;
  }
  const opts = () => ({ format: $("format").value === "facturx" ? "cii" : $("format").value, profile: $("profile").value });
  let fontBytes = null;
  const loadFonts = async () => {
    if (fontBytes) return fontBytes;
    const get = async (n) => new Uint8Array(await (await fetch(`fonts/PreflightSans-${n}.ttf`)).arrayBuffer());
    fontBytes = { regular: await get("Regular"), bold: await get("Bold") };
    return fontBytes;
  };
  let lastBlob = null;
  const money = (n, c) => new Intl.NumberFormat(t.locale, { style: "currency", currency: /^[A-Z]{3}$/.test(c) ? c : "EUR" }).format(n);
  const li = (items, cls) => items.length ? `<ul class="msgs ${cls}">${items.map((m) => `<li>${esc(t.path(m.path))}: ${esc(t.message(m.message))}</li>`).join("")}</ul>` : "";

  function showTotals() {
    const r = generateInvoice(draft(), opts());
    const tt = r.totals;
    const keys = ["net", ...(tt && tt.allowances ? ["allowances"] : []), ...(tt && tt.charges ? ["charges"] : []), "tax", "gross", "due"];
    $("totals").innerHTML = tt ? keys.map((k) => `<div class="metric"><strong>${money(k === "allowances" ? -tt[k] : tt[k], $("currency").value.toUpperCase())}</strong><span>${esc(t.totals[k])}</span></div>`).join("") : "";
  }
  document.querySelectorAll("input,select").forEach((el) => el.addEventListener("input", showTotals));

  $("generate").onclick = async () => {
    safe(() => recordUsage(usageStorage(), optedOut(), "einvoice_create_attempted"));
    const pdfWanted = $("format").value === "facturx";
    try { await loadHeavy(); } catch {
      $("result").innerHTML = `<p class="err">${t.loadFailed}</p>`;
      return;
    }
    if (pdfWanted && !Object.hasOwn(FACTURX_PROFILES, $("profile").value)) {
      $("result").innerHTML = `<p class="err">${t.facturxProfile}</p>`;
      return;
    }
    let r = generateInvoice(draft(), opts());
    if (r.ok && pdfWanted) {
      try {
        r = generateFacturX(draft(), { profile: $("profile").value, fonts: await loadFonts() });
      } catch (e) {
        $("result").innerHTML = `<p class="err">${t.pdfFailed(e.message)}</p>`;
        return;
      }
    }
    const out = $("result"), pre = $("xml");
    $("download").disabled = true; pre.hidden = true;
    if (!r.ok) { out.innerHTML = `<p class="err"><b>${t.notCreated}</b></p>${li(r.errors, "err")}${li(r.warnings, "warn")}`; return; }
    lastXml = r.xml; lastName = r.filename;
    lastBlob = pdfWanted ? new Blob([r.pdf], { type: "application/pdf" }) : new Blob([r.xml], { type: "application/xml" });
    const check = buildJsonReport(await preflightDocuments([{ name: r.filename, source: pdfWanted ? r.pdf : r.xml }]));
    const findings = check.errors || [];
    out.innerHTML = `<p class="ok">${t.created}</p>${li(r.warnings, "warn") ? `<p class="warn"><b>${t.profileExpects}</b></p>${li(r.warnings, "warn")}` : ""}` +
      (findings.length ? `<p class="err"><b>${t.preflightFound(findings.length)}</b></p><ul class="msgs err">${findings.map((f) => `<li>${esc(f.rule)} ${esc(f.message)}</li>`).join("")}</ul>` : `<p class="ok">${t.preflightNone}</p>`) +
      (pdfWanted ? `<p class="muted">${t.pdfNote(FACTURX_PROFILES[$("profile").value].filename)}</p>` : "") +
      `<p class="muted">${t.caveat}</p>`;
    pre.textContent = r.xml; pre.hidden = false; $("download").disabled = false;
    safe(() => recordUsage(usageStorage(), optedOut(), pdfWanted ? "einvoice_facturx_created" : "einvoice_created"));
    $("download").textContent = pdfWanted ? t.downloadPdf : t.downloadXml;
  };
  $("download").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(lastBlob || new Blob([lastXml], { type: "application/xml" })); a.download = lastName; a.click();
    URL.revokeObjectURL(a.href);
  };
  const showSections = () => {
    if ($("hrSection")) $("hrSection").hidden = $("profile").value !== "hr";
    if ($("frSection")) $("frSection").hidden = $("profile").value !== "france";
  };
  $("profile").addEventListener("change", showSections);

  /** Fills the form from one of `examples`. */
  function loadExample(ex) {
    const set = (root, vals) => Object.entries(vals || {}).forEach(([k, v]) => { const el = document.querySelector(`#${root} [data-k="${k}"]`); if (el) el.value = v; });
    if (ex.profile && $("profile").value !== ex.profile) { $("profile").value = ex.profile; showSections(); }
    if (ex.format) $("format").value = ex.format;
    set("seller", ex.seller); set("buyer", ex.buyer); set("payment", ex.payment);
    for (const [id, v] of Object.entries(ex.fields || {})) if ($(id)) $(id).value = v;
    if ($("vat_on_debits")) $("vat_on_debits").checked = Boolean(ex.vatOnDebits);
    if (ex.sameDeliveryDate) $("delivery_date").value = $("issue_date").value;
    if (ex.originalDateFromIssue) $("original_invoice_date").value = $("issue_date").value;
    if (ex.dueInDays && !$("due_date").value) $("due_date").value = new Date(Date.parse($("issue_date").value) + ex.dueInDays * 864e5).toISOString().slice(0, 10);
    $("lines").innerHTML = "";
    for (const l of ex.lines || []) lineRow(l);
    $("adjustments").innerHTML = "";
    for (const a of ex.adjustments || []) adjustmentRow(a);
    showTotals();
  }
  $("example").onclick = () => {
    const key = $("exampleCase") ? $("exampleCase").value : t.pickExample($("profile").value);
    if (examples[key]) loadExample(examples[key]);
  };
  safe(() => {
    const q = new URLSearchParams(location.search);
    const want = q.get("profile") || q.get("profil");
    if (want && [...$("profile").options].some((o) => o.value === want)) $("profile").value = want;
  });
  $("addLine").onclick = () => lineRow();
  $("addAdjustment").onclick = () => adjustmentRow();
  showSections();
  $("issue_date").value = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  lineRow();
  showTotals();
  safe(() => { $("usageOptOut").checked = readOptOut(usageStorage()); $("usageOptOut").addEventListener("change", () => writeOptOut(usageStorage(), $("usageOptOut").checked)); });
}
