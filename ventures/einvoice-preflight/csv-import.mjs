// E-Rechnung aus Excel: an invoice list kept in a spreadsheet, saved as CSV, turned into drafts
// the creator (generate.mjs) writes as XRechnung or ZUGFeRD XML. One row per invoice line; rows
// that share an invoice number are one invoice. The seller (name, address, VAT ID, IBAN, contact)
// is typed once on the page, since it is the same on every invoice.
//
// Read the way German Excel saves CSV: ";" or "," or tab between fields (taken from the header
// row), quotes around fields with a separator in them, a byte-order mark, CRLF, the decimal comma
// ("1.234,50"), dates as 31.12.2026, "19 %" and "Stk." as written. Headers are matched by name in
// German or English, case and punctuation ignored (COLUMNS below).
//
// Nothing is guessed silently. The decimal mark is read from the file's own amounts and named in
// the result's notes; a two-digit year, an Excel date
// serial number or a header field that differs between two rows of one invoice is an error on
// that invoice, with the row number. Zero dependencies; runs in Node 20+ and in the browser
// (e-rechnung-aus-excel.html).

/** Canonical field -> header names it is read from (compared after `headerKey`). */
export const COLUMNS = {
  number: ["rechnungsnummer", "rechnungsnr", "renr", "rechnung", "belegnummer", "belegnr", "nummer", "invoicenumber", "invoiceno", "invoice", "number", "nr"],
  issue_date: ["rechnungsdatum", "datum", "belegdatum", "issuedate", "invoicedate", "date"],
  due_date: ["faelligam", "faelligkeit", "faelligkeitsdatum", "faellig", "zahlbarbis", "duedate"],
  delivery_date: ["leistungsdatum", "lieferdatum", "deliverydate"],
  period_start: ["leistungszeitraumvon", "leistungvon", "zeitraumvon", "periodstart"],
  period_end: ["leistungszeitraumbis", "leistungbis", "zeitraumbis", "periodend"],
  document_type: ["belegart", "rechnungsart", "art", "documenttype", "type"],
  original_invoice: ["ursprungsrechnung", "bezugsrechnung", "originalinvoice"],
  buyer_name: ["kunde", "kundenname", "firma", "empfaenger", "rechnungsempfaenger", "name", "buyer", "buyername", "customer", "customername"],
  buyer_street: ["strasse", "str", "anschrift", "adresse", "street", "address"],
  buyer_postal_code: ["plz", "postleitzahl", "postalcode", "zip", "zipcode", "postcode"],
  buyer_city: ["ort", "stadt", "city", "town"],
  buyer_country: ["land", "laendercode", "country", "countrycode"],
  buyer_vat_id: ["ustidnr", "ustid", "ustidnummer", "kundenustidnr", "vatid", "buyervatid"],
  buyer_email: ["email", "emailadresse", "kundenemail", "buyeremail"],
  buyer_reference: ["leitwegid", "kaeuferreferenz", "buyerreference", "ihrzeichen"],
  order_reference: ["bestellnummer", "bestellnr", "auftragsnummer", "ordernumber", "orderreference", "po"],
  description: ["beschreibung", "bezeichnung", "artikel", "leistung", "position", "text", "artikelbezeichnung", "description", "item"],
  quantity: ["menge", "anzahl", "quantity", "qty"],
  unit: ["einheit", "me", "unit"],
  unit_price: ["einzelpreis", "einzelpreisnetto", "preis", "nettopreis", "epnetto", "ep", "unitprice", "price", "netprice"],
  tax_percent: ["mwst", "mwstsatz", "ust", "ustsatz", "steuersatz", "mehrwertsteuer", "umsatzsteuer", "vat", "vatrate", "vatpercent", "taxrate"],
  tax_category: ["steuerkategorie", "kategorie", "vatcategory", "taxcategory"],
  tax_reason: ["befreiungsgrund", "steuerbefreiung", "hinweis", "exemptionreason", "taxreason"],
};

/** Fields that belong to the invoice, not the line: every row of one invoice must agree. */
export const HEADER_FIELDS = ["issue_date", "due_date", "delivery_date", "period_start", "period_end", "document_type", "original_invoice",
  "buyer_name", "buyer_street", "buyer_postal_code", "buyer_city", "buyer_country", "buyer_vat_id", "buyer_email", "buyer_reference", "order_reference"];
/** German names of the invoice fields, as the messages show them. */
export const FIELD_LABELS = { issue_date: "Rechnungsdatum", due_date: "Fälligkeitsdatum", delivery_date: "Leistungsdatum", period_start: "Leistungszeitraum von", period_end: "Leistungszeitraum bis", document_type: "Belegart", original_invoice: "Ursprungsrechnung",
  buyer_name: "Kunde", buyer_street: "Straße", buyer_postal_code: "PLZ", buyer_city: "Ort", buyer_country: "Land", buyer_vat_id: "USt-IdNr.", buyer_email: "E-Mail", buyer_reference: "Käuferreferenz", order_reference: "Bestellnummer",
  number: "Rechnungsnummer", description: "Beschreibung", unit_price: "Einzelpreis" };
export const REQUIRED = ["number", "issue_date", "buyer_name", "description", "unit_price"];

// Units as German spreadsheets write them that units.mjs does not list ("St." is a Stück).
const EXTRA_UNITS = { st: "C62", "st.": "C62", stck: "C62", "stck.": "C62", pausch: "LS", "pausch.": "LS" };

/** A header as compared: lower case, umlauts spelled out, everything but letters and digits dropped. */
export function headerKey(raw) {
  return String(raw ?? "").toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");
}

const FIELD_BY_KEY = new Map();
for (const [field, names] of Object.entries(COLUMNS)) for (const n of names) if (!FIELD_BY_KEY.has(n)) FIELD_BY_KEY.set(n, field);
// Headers that name a tax rate with its unit ("MwSt %", "USt-Satz in %") reduce to these keys too.
for (const k of ["mwstprozent", "ustprozent", "mwstin", "ustin", "steuersatzin"]) FIELD_BY_KEY.set(k, "tax_percent");

/** The separator of a CSV file: the one of ";", tab and "," found most often outside quotes on its first line. */
export function detectDelimiter(textIn) {
  const first = [];
  let quoted = false;
  for (const ch of textIn) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === "\n" || ch === "\r")) break;
    first.push(quoted ? "" : ch);
  }
  const count = (c) => first.filter((x) => x === c).length;
  return [";", "\t", ","].reduce((best, c) => (count(c) > count(best) ? c : best), ";");
}

/** RFC 4180 CSV into rows of strings: quoted fields, "" inside quotes, CRLF or LF, a leading BOM. */
export function parseCsv(textIn, delimiter = detectDelimiter(textIn)) {
  const src = String(textIn ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/**
 * The decimal mark of the file's numbers. A value with two or fewer digits after its last mark
 * ("12,5", "1.234,50", "9.99") or both marks ("1,234.50") decides; "1.500" or "1,500" decides
 * nothing. The majority wins; with no deciding value, a ";"-separated file (German Excel) reads
 * the comma and any other the dot.
 */
export function detectDecimal(values, delimiter = ";") {
  let comma = 0, dot = 0;
  for (const v of values) {
    const s = String(v ?? "").replace(/[^\d.,-]/g, "");
    if (/\d,\d{1,2}$/.test(s) || /\.\d{3},\d+$/.test(s)) comma++;
    else if (/\d\.\d{1,2}$/.test(s) || /,\d{3}\.\d+$/.test(s)) dot++;
  }
  if (comma !== dot) return comma > dot ? "," : ".";
  return delimiter === ";" ? "," : ".";
}

/** A number as a spreadsheet wrote it, with the file's decimal mark: "1.234,50 €" -> 1234.5. Null if not a number. */
export function readNumber(raw, decimal = ",") {
  let s = String(raw ?? "").trim().replace(/\s| |€|EUR|%/gi, "");
  if (!s) return null;
  if (/^\(.*\)$/.test(s)) s = `-${s.slice(1, -1)}`;
  const thousands = decimal === "," ? "." : ",";
  if (!new RegExp(`^-?\\d{1,3}(\\${thousands}\\d{3})+(\\${decimal}\\d+)?$|^-?\\d+(\\${decimal}\\d+)?$`).test(s)) return null;
  const n = Number(s.split(thousands).join("").replace(decimal, "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * A date as written in a German or ISO spreadsheet, as YYYY-MM-DD: "31.12.2026", "1.2.2027",
 * "2026-12-31". Returns { date } or { error }: a two-digit year or a bare serial number is refused,
 * since either could be read wrong.
 */
export function readDate(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return { date: "" };
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  let y, mo, d;
  if (m) [, y, mo, d] = m;
  else if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s))) [, d, mo, y] = m;
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) return { error: `Datum "${s}" ist mehrdeutig (Tag/Monat oder Monat/Tag): bitte als TT.MM.JJJJ oder JJJJ-MM-TT schreiben.` };
  else if (/^\d{1,2}\.\d{1,2}\.\d{2}$/.test(s)) return { error: `Datum "${s}" hat ein zweistelliges Jahr: bitte vierstellig schreiben (TT.MM.JJJJ).` };
  else if (/^\d{5}$/.test(s)) return { error: `"${s}" ist eine Excel-Datumszahl, kein Datum: die Spalte in Excel als Datum (TT.MM.JJJJ) formatieren und neu als CSV speichern.` };
  else return { error: `"${s}" ist kein Datum in der Form TT.MM.JJJJ oder JJJJ-MM-TT.` };
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const dt = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso) return { error: `"${s}" ist kein gültiges Datum.` };
  return { date: iso };
}

/** Header row -> { map: column index -> field, unknown: headers not used, missing: required fields with no column }. */
export function mapHeaders(header) {
  const map = [];
  const seen = new Set();
  const unknown = [];
  header.forEach((h, i) => {
    const field = FIELD_BY_KEY.get(headerKey(h));
    if (field && !seen.has(field)) { map[i] = field; seen.add(field); } else if (String(h).trim()) unknown.push(String(h).trim());
  });
  return { map, unknown, missing: REQUIRED.filter((f) => !seen.has(f)) };
}

const DOC_TYPES = { gutschrift: "credit_note", rechnungskorrektur: "credit_note", stornorechnung: "credit_note", creditnote: "credit_note", credit: "credit_note", rechnung: "invoice", invoice: "invoice" };

/**
 * CSV text + the seller's details -> { invoices, errors, notes, columns }.
 * Each invoice: { number, rows: [line numbers in the file], draft, errors: [{ row, message }] }.
 * `seller` is the creator's party object; `payment` its { iban, bic, account_name }; `terms` free text.
 */
export function importCsv(textIn, { seller = {}, payment = {}, terms = "", currency = "EUR", defaultCountry = "DE" } = {}) {
  const errors = [], notes = [];
  const delimiter = detectDelimiter(String(textIn ?? "").replace(/^\uFEFF/, ""));
  const rows = parseCsv(textIn, delimiter);
  if (rows.length < 2) return { invoices: [], errors: ["Die Datei hat keine Zeilen unter der Kopfzeile."], notes, columns: [] };
  const { map, unknown, missing } = mapHeaders(rows[0]);
  const columns = rows[0].map((h, i) => ({ header: String(h).trim(), field: map[i] || "" }));
  if (missing.length) {
    errors.push(`Spalten fehlen: ${missing.map((f) => FIELD_LABELS[f]).join(", ")}. Erwartet werden mindestens Rechnungsnummer, Rechnungsdatum, Kunde, Beschreibung und Einzelpreis (Kopfzeile in Zeile 1).`);
    return { invoices: [], errors, notes, columns };
  }
  if (unknown.length) notes.push(`Nicht verwendete Spalten: ${unknown.join(", ")}.`);
  const get = (r, field) => { const i = map.indexOf(field); return i < 0 ? "" : String(r[i] ?? "").trim(); };
  const numeric = rows.slice(1).flatMap((r) => ["quantity", "unit_price", "tax_percent"].map((f) => get(r, f)));
  const decimal = detectDecimal(numeric, delimiter);
  notes.push(decimal === "," ? "Zahlen gelesen mit Dezimalkomma (1.234,50)." : "Zahlen gelesen mit Dezimalpunkt (1,234.50).");

  const byNumber = new Map();
  rows.slice(1).forEach((r, k) => {
    const rowNo = k + 2;
    const number = get(r, "number");
    if (!number) { errors.push(`Zeile ${rowNo}: keine Rechnungsnummer, Zeile übersprungen.`); return; }
    if (!byNumber.has(number)) byNumber.set(number, { number, rows: [], head: {}, headRow: {}, lines: [], errors: [] });
    const inv = byNumber.get(number);
    inv.rows.push(rowNo);
    for (const f of HEADER_FIELDS) {
      const v = get(r, f);
      if (!v) continue;
      if (inv.head[f] === undefined) { inv.head[f] = v; inv.headRow[f] = rowNo; }
      else if (inv.head[f] !== v) inv.errors.push({ row: rowNo, message: `${FIELD_LABELS[f]}: "${v}" weicht von Zeile ${inv.headRow[f]} ab ("${inv.head[f]}"). Alle Zeilen einer Rechnung brauchen dieselben Rechnungsangaben.` });
    }
    const line = { description: get(r, "description") };
    const qtyRaw = get(r, "quantity");
    const quantity = qtyRaw ? readNumber(qtyRaw, decimal) : 1;
    if (quantity === null) inv.errors.push({ row: rowNo, message: `Menge "${qtyRaw}" ist keine Zahl.` });
    line.quantity = quantity ?? qtyRaw;
    const priceRaw = get(r, "unit_price");
    const price = readNumber(priceRaw, decimal);
    if (price === null) inv.errors.push({ row: rowNo, message: `Einzelpreis "${priceRaw}" ist keine Zahl.` });
    line.unit_price = price ?? priceRaw;
    const taxRaw = get(r, "tax_percent");
    const tax = taxRaw ? readNumber(taxRaw, decimal) : null;
    if (taxRaw && tax === null) inv.errors.push({ row: rowNo, message: `Steuersatz "${taxRaw}" ist keine Zahl.` });
    // A rate written as a fraction (Excel's percent format saved as 0,19) is the same rate.
    line.tax_percent = tax !== null && tax > 0 && tax < 1 ? Math.round(tax * 10000) / 100 : (tax ?? 0);
    if (!taxRaw) inv.errors.push({ row: rowNo, message: "Kein Steuersatz: 19, 7 oder 0 (mit Steuerkategorie und Befreiungsgrund) eintragen." });
    const unit = get(r, "unit");
    line.unit = Object.hasOwn(EXTRA_UNITS, unit.toLowerCase()) ? EXTRA_UNITS[unit.toLowerCase()] : unit;
    const category = get(r, "tax_category"), reason = get(r, "tax_reason");
    // A 0 % line with no category would be written as Z (zero rate) and pass the official rules
    // (excel-bench.mjs): right for the Nullsatz of § 12 (3) UStG, wrong for a Kleinunternehmer
    // (E, with the § 19 note), a § 13b invoice (AE) or an intra-EU supply (K). So the file says which.
    if (tax === 0 && !category) inv.errors.push({ row: rowNo, message: "MwSt 0 ohne Steuerkategorie: E mit Befreiungsgrund (z. B. „Kleinunternehmer gemäß § 19 UStG“), AE (§ 13b UStG), K (innergemeinschaftliche Lieferung), G (Ausfuhr) oder Z (Nullsatz, § 12 Abs. 3 UStG) in die Spalte Steuerkategorie schreiben." });
    if (category) line.tax_category = category;
    if (reason) line.tax_reason = reason;
    inv.lines.push({ ...line, _row: rowNo });
  });

  const invoices = [];
  for (const inv of byNumber.values()) {
    const h = inv.head;
    const date = (f) => {
      if (!h[f]) return "";
      const r = readDate(h[f]);
      if (r.error) inv.errors.push({ row: inv.headRow[f], message: r.error });
      return r.date || "";
    };
    const docType = DOC_TYPES[headerKey(h.document_type)] || (h.document_type ? null : "invoice");
    if (docType === null) inv.errors.push({ row: inv.headRow.document_type, message: `Belegart "${h.document_type}" unbekannt: "Rechnung" oder "Gutschrift" (Rechnungskorrektur) schreiben.` });
    const buyerEmail = h.buyer_email || "";
    const draft = {
      document_type: docType || "invoice",
      number: inv.number,
      issue_date: date("issue_date"),
      due_date: date("due_date"),
      delivery_date: date("delivery_date"),
      period: { start: date("period_start"), end: date("period_end") },
      currency,
      buyer_reference: h.buyer_reference || "",
      order_reference: h.order_reference || "",
      original_invoice: h.original_invoice || "",
      terms,
      seller,
      buyer: {
        name: h.buyer_name || "",
        street: h.buyer_street || "",
        postal_code: h.buyer_postal_code || "",
        city: h.buyer_city || "",
        country: (h.buyer_country || defaultCountry).toUpperCase() === "DEUTSCHLAND" ? "DE" : (h.buyer_country || defaultCountry),
        vat_id: h.buyer_vat_id || "",
        endpoint: buyerEmail ? { scheme: "EM", id: buyerEmail } : null,
      },
      payment,
      lines: inv.lines.map(({ _row, ...l }) => l),
    };
    // § 14 (4) Nr. 6 UStG asks for the date of supply. With no Leistungsdatum or period in the file,
    // the invoice date is written as the date of supply and the note says so, the usual wording.
    if (!draft.delivery_date && !draft.period.start && draft.issue_date) {
      draft.delivery_date = draft.issue_date;
      draft.note = "Das Leistungsdatum entspricht dem Rechnungsdatum.";
    }
    invoices.push({ number: inv.number, rows: inv.rows, lineRows: inv.lines.map((l) => l._row), draft, errors: inv.errors });
  }
  return { invoices, errors, notes, columns, delimiter, decimal };
}

// ---- A ZIP file of the written invoices (stored, no compression: XML of a few kB each). ----

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** [{ name, data: string | Uint8Array }] -> the bytes of a ZIP archive (method 0, UTF-8 names). */
export function zipFiles(files, when = new Date()) {
  const enc = new TextEncoder();
  const dosTime = ((when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1)) & 0xffff;
  const dosDate = (((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate()) & 0xffff;
  const parts = [], central = [];
  let offset = 0;
  const used = new Set();
  for (const f of files) {
    let name = String(f.name).replace(/[\\/:*?"<>|]+/g, "_");
    for (let i = 2; used.has(name); i++) name = String(f.name).replace(/(\.[^.]*)?$/, `-${i}$1`);
    used.add(name);
    const nameBytes = enc.encode(name);
    const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true); local.setUint16(10, dosTime, true); local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true); local.setUint16(28, 0, true);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true); cd.setUint16(12, dosTime, true); cd.setUint16(14, dosDate, true);
    cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true);
    cd.setUint16(28, nameBytes.length, true); cd.setUint32(42, offset, true);
    parts.push(new Uint8Array(local.buffer), nameBytes, data);
    central.push(new Uint8Array(cd.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}
