// The FIPS-validated encryption page: every quotation is word for word in a saved source (fixtures/fips/,
// hashes pinned so a silent edit fails), the score table is the calculator's own deduction(), the
// app's partial-credit label is quoted exactly, and the pages that mention 3.13.11's partial credit link here.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  APP_PARTIAL_LABEL,
  CRYPTO_IDS,
  FIPS_PATH,
  fipsCounts,
  fipsScoring,
  PLACES,
  QUOTES,
} from "../src/fips.mjs";
import { buildPages } from "../src/pages.mjs";
import { source } from "../src/site.mjs";
import { REQUIREMENTS } from "../src/sprs.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");

// sha256 of each saved source (read 29 Nov 2026; fixtures/fips/README.md).
const HASHES = {
  "fips/cfr-32-170.21.txt": "735ab9b65a818b6ea928f1065561ed211b5b16dc6fc26a00c6ce3de321434bbd",
  "fips/cfr-32-170.24.txt": "c4a438c99da9c434ceead664786a57c0b384957921fb90ccc16ad88cd9da79a7",
  "fips/nist-cmvp-fips-140-3-transition.txt":
    "4c94d60f934222a26e61a6acc0a85cd850f282c9bde1ce1b63de11c2bb699c5e",
  "fips/nist-cmvp-overview.txt": "cc6674f700c48cb9e6964b7f1de9bc07d3c75acbb73934f06fff7f1d94231aa4",
  "fips/nist-cmvp-validated-modules.txt":
    "4770bc84f5fec779d184243015c12ac571f38e411fb059004dda6937e8797164",
  "fips/nist-sp-800-171r2-3.13.11.txt":
    "01b1f5fd46b349175f36164e3055291495d97df64a8dc59581bd62c779cd59a2",
};

test("the saved sources are the ones read", () => {
  for (const [f, h] of Object.entries(HASHES))
    assert.equal(createHash("sha256").update(fixture(f)).digest("hex"), h, f);
  assert.ok(fixture("fips/cfr-32-170.21.txt").startsWith("§ 170.21 Plan of Action and Milestones"));
  assert.ok(fixture("fips/cfr-32-170.24.txt").startsWith("§ 170.24 CMMC Scoring Methodology."));
});

test("every quotation is word for word in its source", () => {
  for (const [id, { file, text }] of Object.entries(QUOTES)) {
    assert.ok(Object.hasOwn(HASHES, file), `${id}: ${file} is not pinned`);
    assert.ok(flat(fixture(file)).includes(flat(text)), `${id} not in ${file}`);
  }
});

test("the score table is the calculator's, and matches 170.24", () => {
  assert.deepEqual(fipsScoring(), { validated: 0, notValidated: 3, notEncrypted: 5 });
  assert.match(QUOTES.scoring.text, /not FIPS-validated, three \(3\) points/);
  assert.match(QUOTES.scoring.text, /not employed; five \(5\) points/);
});

test("the requirement text is the official extract's, and the app's partial label is exact", () => {
  const app = readFileSync(
    new URL("../../cmmc/src/shared/controls/scoring.ts", import.meta.url),
    "utf8",
  );
  assert.ok(app.includes(`label: "${APP_PARTIAL_LABEL}"`));
  assert.ok(
    fixture("fips/nist-sp-800-171r2-3.13.11.txt").includes(
      REQUIREMENTS.find((r) => r.nistId === "3.13.11").text,
    ),
  );
  for (const id of CRYPTO_IDS)
    assert.ok(
      REQUIREMENTS.some((r) => r.nistId === id),
      id,
    );
  for (const p of PLACES) for (const id of p.ids) assert.ok(CRYPTO_IDS.includes(id), id);
  assert.deepEqual(fipsCounts(), {
    quotes: 21,
    places: 7,
    cryptoRequirements: 5,
    cryptoPoints: 13,
  });
});

test("the page shows every quotation, says what is ours, and is linked from the scoring pages", () => {
  const pages = buildPages();
  const page = pages.find((p) => p.path === FIPS_PATH);
  assert.ok(page);
  assert.ok(page.title.length <= 70, `title ${page.title.length}`);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  for (const id of Object.keys(QUOTES))
    assert.ok(page.body.includes(`data-quote="${id}"`), `${id} unused on the page`);
  for (const id of [
    "nist-cmvp",
    "nist-cmvp-modules",
    "nist-cmvp-transition",
    "cfr-170-21",
    "cfr-170-24",
  ])
    assert.ok(page.body.includes(source(id).url), id);
  assert.match(page.body, /our reading/i);
  assert.doesNotMatch(page.body, /undefined|NaN/);
  // Every quotation is shown exactly as saved: nothing edits q()'s output afterwards.
  const esc = (x) =>
    x
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  for (const [id, { text }] of Object.entries(QUOTES))
    assert.ok(
      page.body.includes(`data-quote="${id}">${esc(text)}</q>`),
      `${id} altered on the page`,
    );
  assert.equal(
    (page.body.match(/<tr><th scope="row">/g) ?? []).length,
    3 + CRYPTO_IDS.length + PLACES.length,
  );
  assert.ok(page.faq.length >= 6);
  for (const from of ["/sprs-score-calculator", "/cmmc-poam-eligible-requirements"])
    assert.ok(pages.find((p) => p.path === from).body.includes(`href="${FIPS_PATH}"`), from);
});
