// The German "Mengeneinheit in der E-Rechnung" page: every measured row on it is bound to
// mengeneinheit-bench.mjs, so a change to the creator or the checker that moves a result fails
// here until the page is updated. Also INV-080 (a valid code that reads like a German
// abbreviation for another unit) and the creator's German goods and package words.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable, draft } from "./mengeneinheit-bench.mjs";
import { generateInvoice } from "./generate.mjs";
import { AMBIGUOUS_UNITS, LOOKALIKE_UNITS, UNIT_ALIASES, UNIT_CODES, inspectLookalikeUnitCodes, inspectUnitCodes, suggestUnitCode } from "./units.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-mengeneinheit.html");
const rows = await caseTable();

// [how the file was made, built-in (blocking ids, then warnings), official blocking].
const W = "INV-080 (warning)";
const EXPECTED = [
  ["erstellt", [], []],
  ["edited", [], []],
  ["edited", [], []],
  ["edited", ["INV-069"], ["BR-CL-23"]],
  ["edited", [W], []],
  ["edited", ["INV-069"], ["BR-CL-23"]],
  ["edited", ["INV-069"], ["BR-CL-23"]],
  ["edited", [W], []],
  ["edited", ["INV-069"], ["BR-CL-23"]],
  ["edited", ["INV-069"], ["BR-CL-23"]],
  ["edited", ["INV-069"], ["BR-CL-23"]],
  ["edited", [W], []],
  ["refused", null, null],
  ["edited", ["INV-069"], ["BR-CL-23"]],
];
const BUILTIN_CELL = {
  "": "keine Meldung",
  "INV-069": "Fehler INV-069 (kein Einheiten-Code)",
  [W]: "Warnung INV-080 (Code meint eine andere Einheit)",
};
const link = (id) => `<a href="rules/de/${id.toLowerCase()}.html">${id}</a>`;
const officialCell = (ids) => (ids.length ? `abgewiesen: ${ids.map(link).join(", ")}` : "keine Meldung");
const units = (xml) => xml.match(/unitCode="[^"]*"/g).map((u) => u.slice(10, -1));

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the example is the invoice the page describes: six units from typed words, 1,100.70 net", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  assert.ok(g.ok);
  assert.deepEqual(units(g.xml), ["C62", "XCT", "PR", "XRO", "LTR", "XPX"]);
  assert.match(g.xml, /<cbc:TaxExclusiveAmount currencyID="EUR">1100\.70</);
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">209\.13</);
  assert.match(html, /zusammen 1\.100,70 Euro netto und 209,13 Euro Umsatzsteuer/);
  assert.match(html, /der Ersteller schrieb C62, XCT, PR, XRO, LTR und XPX/);
});

test("every case is on the page's table and checked on a file (one refused by the creator)", () => {
  assert.equal(rows.length, CASES.length);
  assert.equal(rows.length, EXPECTED.length);
  rows.forEach((r, i) => {
    const how = r.refused.length ? "refused" : r.edited ? "edited" : "erstellt";
    assert.equal(how, EXPECTED[i][0], r.label);
    if (how !== "refused") assert.ok(r.xml && r.result, r.label);
  });
  const refused = rows.find((r) => r.refused.length);
  assert.deepEqual(refused.refused, ["lines[5].unit"]);
  assert.match(refused.refusedText[0].message, /Write XPX if it is a pallet \(Palette\); PAL is the code for pascal/);
});

test("the built-in checks give what the page says", () => {
  rows.forEach((r, i) => {
    if (!r.result) return;
    assert.deepEqual([...r.result.builtin.blocking, ...r.result.builtin.other].sort(), EXPECTED[i][1], r.label);
  });
});

test("the official rules, when installed, give what the page says", { skip: rows[0].result.official === null && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((r, i) => {
    if (!r.result) return;
    assert.deepEqual([...r.result.official.blocking].sort(), EXPECTED[i][2], r.label);
    assert.deepEqual(r.result.official.other, [], r.label);
  });
});

test("each table row on the page is the measured result, and the counts in the text follow", () => {
  rows.forEach((r, i) => {
    const [how, builtin, official] = EXPECTED[i];
    const cells = how === "refused"
      ? ["nicht erstellt: fragt nach XPX oder PAL", "–", "–"]
      : [how === "edited" ? "geändert (im XML)" : "erstellt", officialCell(official), BUILTIN_CELL[builtin.join(",")]];
    assert.ok(cells[2], `${r.label}: no page wording`);
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${cells.join("</td><td>")}</td></tr>`), r.label);
  });
  const rejected = EXPECTED.filter((e) => e[2] && e[2].length).length;
  const slipped = EXPECTED.filter((e) => e[1] && e[1].includes(W)).length;
  assert.equal(rejected, 7);
  assert.equal(slipped, 3);
  assert.match(html, /14-mal mit anderen Einheiten geprüft: Sieben Varianten werden abgewiesen, und drei bestehen jede offizielle Prüfung/);
  assert.ok(fs.existsSync(new URL("./rules/de/br-cl-23.html", import.meta.url)));
});

test("every code the page recommends is on BR-CL-23's list; the ones it calls invalid are not", () => {
  for (const c of ["C62", "H87", "EA", "XCT", "PR", "XRO", "XPK", "XPX", "XBO", "XCX", "XBG", "XSA", "XBJ", "XCR", "LTR", "KGM", "GRM", "MTR", "DZN", "SET", "HUR", "MTK", "LS", "DAY"]) {
    assert.ok(UNIT_CODES.has(c), c);
  }
  for (const c of ["Stk", "ST", "PCE", "CT", "PA", "RO", "ltr"]) assert.ok(!UNIT_CODES.has(c), c);
  assert.match(html, /hat 2\.162 Codes/);
  assert.equal(UNIT_CODES.size, 2162);
  // Every alias and every ambiguous choice is itself a valid code.
  for (const [w, c] of Object.entries(UNIT_ALIASES)) assert.ok(UNIT_CODES.has(c), `${w} -> ${c}`);
  for (const [w, a] of Object.entries(AMBIGUOUS_UNITS)) for (const c of a.codes) assert.ok(UNIT_CODES.has(c), `${w} -> ${c}`);
});

test("the creator takes German goods and package words, and asks on Pal, Ktn and Fl", () => {
  const one = (unit) => {
    const d = draft();
    d.lines = [{ ...d.lines[0], unit }];
    return generateInvoice(d, { format: "ubl", profile: "xrechnung" });
  };
  const want = { Karton: "XCT", "Krt.": "XCT", Paar: "PR", Packung: "XPK", Rolle: "XRO", Palette: "XPX", Flasche: "XBO", "Fl.": "XBO", Dose: "XCX", Beutel: "XBG", Sack: "XSA", Eimer: "XBJ", Kiste: "XCR", Liter: "LTR", Kilogramm: "KGM", g: "GRM", Dutzend: "DZN", Satz: "SET", Stück: "C62", XPX: "XPX", H87: "H87" };
  for (const [typed, code] of Object.entries(want)) {
    const g = one(typed);
    assert.ok(g.ok, typed);
    assert.deepEqual(units(g.xml), [code], typed);
  }
  for (const [typed, code] of [["Pal", "XPX"], ["PAL", "XPX"], ["Ktn", "XCT"], ["fl", "XBO"]]) {
    const g = one(typed);
    assert.equal(g.ok, false, typed);
    assert.match(g.errors[0].message, new RegExp(`Write ${code} if it is`), typed);
  }
});

test("INV-069 names the code for a known word and asks on an ambiguous one", () => {
  const f = inspectUnitCodes({ lines: [{ unit_code: "ltr" }, { unit_code: "Karton" }, { unit_code: "Pal" }, { unit_code: "CT" }] });
  assert.deepEqual(f.map((x) => x.rule), ["INV-069", "INV-069", "INV-069", "INV-069"]);
  assert.match(f[0].fix, /Write the code LTR/);
  assert.match(f[1].fix, /Write the code XCT/);
  assert.match(f[2].fix, /XPX if it is a pallet/);
  assert.match(f[3].fix, /Use a UN\/ECE code/);
  assert.equal(suggestUnitCode("Pal"), "");
  assert.equal(suggestUnitCode("PAL"), "");
});

test("INV-080: PAL, KTN, FL, STK as written, on BT-130 and BT-150, a warning; nothing else", () => {
  const f = inspectLookalikeUnitCodes({ lines: [{ unit_code: "PAL" }, { unit_code: "KTN", base_quantity_unit: "FL" }, { unit_code: "STK" }, { unit_code: "XPX" }, { unit_code: "pal" }, null] });
  assert.deepEqual(f.map((x) => [x.rule, x.path, x.severity]), [
    ["INV-080", "/lines/0/unit_code", "warning"],
    ["INV-080", "/lines/1/unit_code", "warning"],
    ["INV-080", "/lines/1/base_quantity_unit", "warning"],
    ["INV-080", "/lines/2/unit_code", "warning"],
  ]);
  assert.match(f[0].message, /code for pascal/);
  assert.match(f[0].fix, /write XPX/);
  assert.match(f[3].fix, /write C62 or H87/);
  for (const c of Object.keys(LOOKALIKE_UNITS)) assert.ok(UNIT_CODES.has(c), c);
  assert.deepEqual(inspectLookalikeUnitCodes(null), []);
  assert.deepEqual(inspectLookalikeUnitCodes({ lines: "x" }), []);
});

// The paid tree is absent where CI checks out this venture alone; the test runs wherever both are.
const pro = new URL("../einvoice-pro/apps/einvoice-preflight/", import.meta.url);
test("both editions carry the same units and INV-080, and the paid edition explains it", { skip: !fs.existsSync(new URL("units.mjs", pro)) && "paid edition not checked out" }, () => {
  assert.equal(read("units.mjs"), fs.readFileSync(new URL("units.mjs", pro), "utf8"));
  for (const f of ["checks.mjs"]) {
    assert.match(read(f), /inspectLookalikeUnitCodes\(invoice\)/);
    assert.match(fs.readFileSync(new URL(f, pro), "utf8"), /inspectLookalikeUnitCodes\(invoice\)/);
  }
  for (const f of ["generate.mjs"]) assert.match(fs.readFileSync(new URL(f, pro), "utf8"), /Object\.hasOwn\(AMBIGUOUS_UNITS, t\.toLowerCase\(\)\)\) return ""/);
  assert.match(fs.readFileSync(new URL("pro/explain-catalog.mjs", pro), "utf8"), /"INV-080": \{/);
  assert.match(fs.readFileSync(new URL("pro/explain-catalog-nl.mjs", pro), "utf8"), /"INV-080": \[/);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});

test("no price claim, no validity claim, no script, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /ist gültig|rechtssicher|garantiert/);
  assert.match(html, /Noch ist nichts zu kaufen/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test("linked from the German pages, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "e-rechnung-handwerker.html", "e-rechnung-mehrere-steuersaetze.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-mengeneinheit\.html/, f);
  }
});
