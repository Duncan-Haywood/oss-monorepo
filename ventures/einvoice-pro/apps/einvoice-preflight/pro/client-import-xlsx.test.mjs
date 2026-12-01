// Importing a firm's client list from an Excel workbook (pro/web/workspace-lib.mjs readXlsxRows,
// rowsToImportText): the first visible sheet becomes the CSV that POST /v1/clients/import already reads.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { parseClientCsv } from "./client-import.mjs";
import { readXlsxRows, rowsToImportText, XlsxError } from "./web/workspace-lib.mjs";

/** A minimal zip writer (stored or deflated entries), so each test states its workbook's XML. */
function zip(/** @type {Record<string, string | Uint8Array>} */ files, { deflate = true } = {}) {
  const enc = new TextEncoder();
  /** @type {Buffer[]} */
  const locals = [];
  /** @type {Buffer[]} */
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = typeof content === "string" ? enc.encode(content) : content;
    const data = deflate ? deflateRawSync(raw) : Buffer.from(raw);
    const n = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(deflate ? 8 : 0, 8);
    lh.writeUInt32LE(data.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(deflate ? 8 : 0, 10);
    ch.writeUInt32LE(data.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(n.length, 28);
    ch.writeUInt32LE(offset, 42);
    locals.push(lh, n, data);
    central.push(ch, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length / 2, 8);
  end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}

const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
/** A workbook in Excel's layout; `sheets` in tab order, the first one may be hidden. */
function workbook(/** @type {{ name: string, xml: string, state?: string }[]} */ sheets, shared = /** @type {string[] | null} */ (null), opts = {}) {
  /** @type {Record<string, string | Uint8Array>} */
  const files = {
    "[Content_Types].xml": '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    "_rels/.rels": `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${sheets
      .map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}"${s.state ? ` state="${s.state}"` : ""} r:id="rId${i + 1}"/>`)
      .join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="/xl/worksheets/sheet${i + 1}.xml"/>`)
      .join("")}${shared ? `<Relationship Id="rId99" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/>` : ""}</Relationships>`,
  };
  sheets.forEach((s, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${s.xml}</sheetData></worksheet>`;
  });
  if (shared) files["xl/sharedStrings.xml"] = `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${shared.map((x) => `<si>${x}</si>`).join("")}</sst>`;
  return zip(files, opts);
}

/** @param {Promise<unknown>} p @param {string} code */
async function rejectsWith(p, code) {
  await assert.rejects(p, (/** @type {unknown} */ e) => e instanceof XlsxError && e.code === code);
}

test("a workbook LibreOffice wrote from a German client list reads row for row, Excel's row numbers kept", async () => {
  const x = await readXlsxRows(new Uint8Array(readFileSync(new URL("./testdata/mandanten-libreoffice.xlsx", import.meta.url))));
  assert.equal(x.sheet, "mandanten");
  assert.deepEqual(x.rows[0], ["Mandantennummer", "Mandant", "USt-IdNr.", "Land", "Größe"]);
  assert.deepEqual(x.rows[4], [], "row 5 is blank in the sheet");
  const r = parseClientCsv(rowsToImportText(x.rows));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.columns, { reference: "Mandantennummer", name: "Mandant", vatId: "USt-IdNr.", country: "Land", size: "Größe" });
  assert.deepEqual(r.rows, [
    { line: 2, name: "Dach GmbH", country: "DE", vatId: "DE123456789", reference: "10001", size: "large" },
    { line: 3, name: "Müller; Söhne KG", country: "AT", vatId: "ATU12345678", reference: "10002", size: "small" },
    { line: 4, name: "Atelier Dupont SARL", country: "FR", vatId: "FR12345678901", reference: "10003", size: "" },
    { line: 6, name: 'Firma "Kowalski" sp. z o.o.', country: "PL", vatId: "PL5260001246", reference: "10005", size: "micro" },
  ]);
});

test("Excel's cell kinds: shared strings with rich runs, inline strings, numbers, booleans, formula results, errors; gaps kept", async () => {
  const shared = ["<t>Klantnaam</t>", "<t>BTW-nummer</t>", "<r><t>Bakkerij </t></r><r><rPr><b/></rPr><t>Peeters &amp; Zn</t></r><rPh><t>x</t></rPh>", "<t>Klantnummer</t>"];
  const xml =
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="s"><v>3</v></c></row>' +
    '<row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3" t="inlineStr"><is><t xml:space="preserve">BE0123456789</t></is></c><c r="D3"><v>44</v></c></row>' +
    '<row r="4"><c r="A4" t="str"><f>A3&amp;" BV"</f><v>Bakkerij Peeters BV</v></c><c r="B4" t="e"><v>#N/A</v></c><c r="C4" t="b"><v>1</v></c><c r="D4"><v>45</v></c></row>';
  const x = await readXlsxRows(workbook([{ name: "Klanten", xml }], shared));
  assert.deepEqual(x.rows, [["Klantnaam", "BTW-nummer", "", "Klantnummer"], [], ["Bakkerij Peeters & Zn", "BE0123456789", "", "44"], ["Bakkerij Peeters BV", "", "TRUE", "45"]]);
  const r = parseClientCsv(rowsToImportText(x.rows));
  assert.deepEqual(r.rows[0], { line: 3, name: "Bakkerij Peeters & Zn", country: "BE", vatId: "BE0123456789", reference: "44", size: "" });
  assert.equal(r.rows[1].line, 4);
});

test("the first visible sheet is read: a hidden sheet before it is passed over; stored (uncompressed) entries read too", async () => {
  const hidden = { name: "Setup", state: "hidden", xml: '<row r="1"><c r="A1" t="inlineStr"><is><t>Nothing here</t></is></c></row>' };
  const list = { name: "Clients", xml: '<row r="1"><c r="A1" t="inlineStr"><is><t>Name</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Dach GmbH</t></is></c></row>' };
  for (const deflate of [true, false]) {
    const x = await readXlsxRows(workbook([hidden, list], null, { deflate }));
    assert.equal(x.sheet, "Clients");
    assert.deepEqual(parseClientCsv(rowsToImportText(x.rows)).rows.map((r) => r.name), ["Dach GmbH"]);
  }
});

test("tabs, line breaks, quotes, commas and semicolons inside cells do not split columns or rows", async () => {
  const xml =
    '<row r="1"><c r="A1" t="inlineStr"><is><t>Name, firm</t></is></c><c r="B1" t="inlineStr"><is><t>Country;code</t></is></c></row>' +
    '<row r="2"><c r="A2" t="inlineStr"><is><t>"Dach"\tGmbH\nNord, Süd; Ost</t></is></c><c r="B2" t="inlineStr"><is><t>DE</t></is></c></row>' +
    '<row r="3"><c r="A3" t="inlineStr"><is><t>Zweite</t></is></c></row>';
  const csv = rowsToImportText((await readXlsxRows(workbook([{ name: "S", xml }]))).rows);
  const r = parseClientCsv(csv);
  assert.equal(r.separator, "\t");
  // "Name, firm" is not a header the importer knows, so nothing is read as the name column.
  assert.equal(r.errors[0]?.code, "no_name_column");
  const ok = parseClientCsv(csv.replace('"Name  firm"', '"Name"'));
  assert.deepEqual(ok.rows.map((x) => [x.line, x.name]), [[2, '"Dach" GmbH Nord, Süd; Ost'], [3, "Zweite"]]);
});

test("files that are not a readable workbook get a named reason, never a guess", async () => {
  const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
  await rejectsWith(readXlsxRows(ole), "xlsx_old");
  await rejectsWith(readXlsxRows(new TextEncoder().encode("Name;Land\nDach;DE\n")), "xlsx_bad");
  await rejectsWith(readXlsxRows(zip({ "word/document.xml": "<w/>" })), "xlsx_bad");
  await rejectsWith(readXlsxRows(workbook([{ name: "Empty", xml: "" }])), "xlsx_empty");
  await rejectsWith(readXlsxRows(workbook([{ name: "Only", state: "hidden", xml: "" }])), "xlsx_empty");
  const truncated = workbook([{ name: "S", xml: '<row r="1"><c r="A1"><v>1</v></c></row>' }]).slice(0, 60);
  await rejectsWith(readXlsxRows(truncated), "xlsx_bad");
});

test("a zip bomb stops at the part cap instead of filling memory", async () => {
  const big = new Uint8Array(17 * 1024 * 1024).fill(0x20);
  const files = { "_rels/.rels": "", "xl/workbook.xml": big };
  const bytes = zip(files);
  assert.ok(bytes.length < 100_000, "the bomb is small on disk");
  await rejectsWith(readXlsxRows(bytes), "xlsx_too_large");
  // The same bomb with a lying header (declared size 1 byte) is stopped while inflating.
  const lying = new Uint8Array(bytes);
  const dv = new DataView(lying.buffer);
  for (let i = lying.length - 22; i >= 0; i--)
    if (dv.getUint32(i, true) === 0x02014b50 && new TextDecoder().decode(lying.subarray(i + 46, i + 46 + 15)) === "xl/workbook.xml") dv.setUint32(i + 24, 1, true);
  await rejectsWith(readXlsxRows(lying), "xlsx_too_large");
});
