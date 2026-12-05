// The German "Rabatt in der E-Rechnung" page: every measured row on it is bound to rabatt-bench.mjs,
// so a change to the creator or the checker that moves a result fails here until the page is
// updated. UBL and CII share one row on the page, so both must give the same result.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { pageCells, rabattTable, VARIANTS } from "./rabatt-bench.mjs";

const html = fs.readFileSync(new URL("./e-rechnung-rabatt.html", import.meta.url), "utf8");
const rows = await rabattTable();
const official = rows[0].official !== null;
const ubl = rows.filter((r) => r.format === "ubl");
const cii = rows.filter((r) => r.format === "cii");

/** label -> the row as the page shows it (official cell, built-in cell). */
const tr = (label) => html.match(new RegExp(`<tr><td>${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</td><td>([^<]*)</td><td>([^<]*)</td></tr>`));

test("German page with the disclaimer, the licence line and the page's own counts", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, new RegExp(`Wir haben ${VARIANTS.length} Schreibweisen gemessen`));
  assert.match(html, new RegExp(`${VARIANTS.length} Schreibweisen gemessen: acht weisen`));
  for (const f of ["br-32", "br-33", "br-co-11", "br-co-13", "br-s-08", "skonto-e-rechnung", "abschlagsrechnung-e-rechnung"]) {
    const path = f.startsWith("br-") ? `rules/de/${f}.html` : `${f}.html`;
    assert.ok(fs.existsSync(new URL(`./${path}`, import.meta.url)), path);
  }
});

test("no variant is refused by the creator, and UBL and CII give the same result", () => {
  assert.equal(ubl.length, VARIANTS.length);
  for (const r of rows) assert.equal(r.refused, undefined, `${r.format} ${r.label}: ${r.refused}`);
  ubl.forEach((r, i) => assert.deepEqual(pageCells(cii[i])[1], pageCells(r)[1], `built-in: ${r.label}`));
});

test("each row's built-in cell is the measured result", () => {
  for (const r of ubl) {
    const row = tr(r.label);
    assert.ok(row, `row missing: ${r.label}`);
    assert.equal(row[2], pageCells(r)[1], r.label);
  }
  // The page's prose claims about the checker's own rules.
  const flagged = ubl.filter((r) => pageCells(r)[1] !== "keine Meldung").map((r) => r.label);
  assert.equal(flagged.length, 6);
  assert.ok(flagged.some((l) => l.startsWith("Prozent passt nicht")));
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  ubl.forEach((r, i) => {
    assert.deepEqual(pageCells(cii[i]), pageCells(r), `CII vs UBL: ${r.label}`);
    assert.equal(tr(r.label)[1], pageCells(r)[0], r.label);
  });
  // Eight wrong forms refused by the official rules; four correct forms, the negative quantity and
  // the mismatched percentage pass them all.
  const refused = ubl.filter((r) => pageCells(r)[0] !== "keine Meldung");
  assert.equal(refused.length, 8);
  const pct = ubl.find((r) => r.label.startsWith("Prozent passt nicht"));
  assert.deepEqual(pct.official.filter((id) => !id.startsWith("INV-")), []);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});
