import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  placeholdersOf,
  renderNotice,
  TX_AFFIDAVIT_PHRASES,
  TX_HOMESTEAD_NOTICE,
  TX_LIEN_AFFIDAVIT_ID,
  TX_RETAINAGE_AFFIDAVIT_ID,
  toPlainText,
  txLienAffidavit,
} from "../src/index.ts";

// Tex. Prop. Code §§ 53.054 and 53.254 as published by the Texas Legislature (see the header).
const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
const STATUTE = normalize(
  readFileSync(new URL("../sources/tx-53-054.txt", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => !l.startsWith("#"))
    .join(" "),
);

// §§ 53.052 and 53.057 (the retainage affidavit's deadline and notice), from the same chapter file.
const NOTICES = normalize(
  readFileSync(new URL("../sources/tx-53-notices.txt", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => !l.startsWith("#"))
    .join(" "),
);

const DATA = {
  county: "Travis",
  affiant: "Maria Lopez, President",
  amountClaimed: "$48,250.00",
  owner: "Riverside Holdings LLC\n100 Congress Ave, Austin, TX 78701",
  workDescription: "Electrical labor and materials",
  workMonths: "March 2026, April 2026",
  employedBy: "Lone Star Builders Inc.\n55 Lamar Blvd, Austin, TX 78704",
  originalContractor: "Lone Star Builders Inc.\n55 Lamar Blvd, Austin, TX 78704",
  propertyDescription: "Lot 4, Block B, Riverside Addition, Travis County, Texas",
  claimant: "Hill Country Electric LLC\n9 Oak St, Round Rock, TX 78664",
  noticesSent: "2026-05-12: notice of claim for March 2026 work, certified mail",
};

test("TX affidavit: each heading is one of § 53.054(a)'s items, word for word", () => {
  for (const phrase of Object.values(TX_AFFIDAVIT_PHRASES)) {
    assert.ok(STATUTE.includes(phrase), `not in § 53.054 as published: ${phrase}`);
  }
  const form = txLienAffidavit();
  const headings = form.body.flatMap((b) =>
    b.type === "heading"
      ? [
          b.text
            .replace(/^\d\. /, "")
            .replace(/:$/, "")
            .toLowerCase(),
        ]
      : [],
  );
  for (const phrase of Object.values(TX_AFFIDAVIT_PHRASES)) {
    assert.ok(headings.includes(phrase.toLowerCase()), `no heading for: ${phrase}`);
  }
  const declared = new Set(form.fields.map((f) => f.key));
  assert.deepEqual(
    [...placeholdersOf(form.body)].filter((k) => !declared.has(k)),
    [],
  );
  assert.equal(form.id, TX_LIEN_AFFIDAVIT_ID);
  assert.equal(form.citation.verification.status, "verified");
  assert.ok(form.notes.some((n) => n.includes("PayApps' wording")));
});

test("TX affidavit: every phrase the notes quote is the statute's", () => {
  let quotes = 0;
  for (const note of txLienAffidavit({ homestead: true }).notes) {
    for (const m of note.matchAll(/"([^"]+)"/g)) {
      const q = normalize((m[1] ?? "").replace(/\\'/g, "'"));
      assert.ok(STATUTE.includes(q), `quoted but not in §§ 53.054/53.254: ${q}`);
      quotes++;
    }
  }
  assert.ok(quotes >= 7, `expected the notes to quote the statute, got ${quotes}`);
});

test("TX affidavit: the homestead notice is § 53.254(f)'s, first on the page", () => {
  assert.ok(STATUTE.includes(`"${TX_HOMESTEAD_NOTICE}"`));
  const home = txLienAffidavit({ homestead: true });
  assert.deepEqual(home.body[0], { type: "notice", text: TX_HOMESTEAD_NOTICE });
  const plain = txLienAffidavit();
  assert.ok(!plain.body.some((b) => b.type === "notice"));
  const r = renderNotice(home, DATA);
  assert.ok(r.ok);
  assert.ok(toPlainText(r.document).includes(TX_HOMESTEAD_NOTICE));
});

test("TX affidavit renders the values, sworn amount and jurat", () => {
  const r = renderNotice(txLienAffidavit(), DATA);
  assert.ok(r.ok);
  const text = toPlainText(r.document);
  assert.match(text, /AFFIDAVIT CLAIMING A MECHANIC'S AND MATERIALMAN'S LIEN/);
  assert.match(text, /personally appeared Maria Lopez, President, who, being duly sworn/);
  assert.match(
    text,
    /The amount of the claim, after all just credits and offsets, is \$48,250\.00/,
  );
  assert.match(text, /Lot 4, Block B, Riverside Addition/);
  assert.match(text, /March 2026, April 2026/);
  assert.match(text, /2026-05-12: notice of claim for March 2026 work, certified mail/);
  assert.match(text, /Sworn to and subscribed before me on/);
  assert.doesNotMatch(text, /\{\{/);
  assert.equal(r.document.citation, "Tex. Prop. Code § 53.054");
});

test("TX affidavit: an original contractor's leaves off the months and the notices", () => {
  const { workMonths: _m, noticesSent: _n, ...gc } = DATA;
  const r = renderNotice(txLienAffidavit(), gc);
  assert.ok(r.ok);
  const text = toPlainText(r.document).toLowerCase();
  assert.ok(!text.includes(TX_AFFIDAVIT_PHRASES.months));
  assert.ok(!text.includes(TX_AFFIDAVIT_PHRASES.notices));
  assert.ok(text.includes(TX_AFFIDAVIT_PHRASES.original));
});

test("TX affidavit refuses a missing legal description and an amount that is not owed", () => {
  const blank = renderNotice(txLienAffidavit(), { ...DATA, propertyDescription: " " });
  assert.equal(blank.ok, false);
  if (!blank.ok)
    assert.deepEqual(
      blank.errors.map((e) => e.field),
      ["propertyDescription"],
    );
  for (const amountClaimed of ["$0.00", "none", "-5"]) {
    const r = renderNotice(txLienAffidavit(), { ...DATA, amountClaimed });
    assert.equal(r.ok, false, amountClaimed);
    if (!r.ok)
      assert.deepEqual(
        r.errors.map((e) => [e.field, e.code]),
        [["amountClaimed", "INVALID_MONEY"]],
      );
  }
});

// Red-team run of 2026-11-30: the amount is printed on a sworn affidavit exactly as typed, and
// the check only asked Number() whether it was positive, so "0x10", "1e5" and "$48,250.005" were
// sworn to. It now takes dollars with optional comma grouping and at most two places of cents.
test("TX affidavit refuses an amount that does not read as dollars and cents", () => {
  for (const amountClaimed of [
    "0x10",
    "0b11",
    "1e5",
    "1,2,3",
    "$48,250.005",
    "$48.250,00",
    "Infinity",
    "$48,25.00",
  ]) {
    const r = renderNotice(txLienAffidavit(), { ...DATA, amountClaimed });
    assert.equal(r.ok, false, amountClaimed);
    if (!r.ok)
      assert.deepEqual(
        r.errors.map((e) => [e.field, e.code]),
        [["amountClaimed", "INVALID_MONEY"]],
        amountClaimed,
      );
  }
  for (const amountClaimed of ["$0.50", "$1", "48250", "$48,250", "$ 48,250.00", "$1,000,000.5"]) {
    const r = renderNotice(txLienAffidavit(), { ...DATA, amountClaimed });
    assert.equal(r.ok, true, amountClaimed);
  }
});

const RETAINAGE = {
  ...DATA,
  amountClaimed: "$12,400.00",
  originalContractEnded: "completed on 2026-10-14",
  noticesSent: "2026-11-10: notice of claim for unpaid retainage, certified mail",
};

test("TX retainage affidavit: same § 53.054 headings, its own title, amount and contract end", () => {
  const form = txLienAffidavit({ retainage: true });
  assert.equal(form.id, TX_RETAINAGE_AFFIDAVIT_ID);
  const headings = form.body.flatMap((b) =>
    b.type === "heading"
      ? [
          b.text
            .replace(/^\d\. /, "")
            .replace(/:$/, "")
            .toLowerCase(),
        ]
      : [],
  );
  for (const phrase of Object.values(TX_AFFIDAVIT_PHRASES)) {
    assert.ok(headings.includes(phrase.toLowerCase()), `no heading for: ${phrase}`);
  }
  const declared = new Set(form.fields.map((f) => f.key));
  assert.deepEqual(
    [...placeholdersOf(form.body)].filter((k) => !declared.has(k)),
    [],
  );
  const r = renderNotice(form, RETAINAGE);
  assert.ok(r.ok);
  const text = toPlainText(r.document);
  assert.match(text, /LIEN FOR RETAINAGE/);
  assert.match(text, /§§ 53\.052\(d\), 53\.054 and 53\.057/);
  assert.match(text, /is \$12,400\.00, retainage withheld under the claimant's contract/);
  assert.match(
    text,
    /The original contract under which the claimant performed was completed on 2026-10-14\./,
  );
  assert.match(text, /claims a lien for unpaid retainage/);
  assert.match(text, /2026-11-10: notice of claim for unpaid retainage/);
  // The work affidavit is unchanged by the option.
  const work = renderNotice(txLienAffidavit(), DATA);
  assert.ok(work.ok);
  assert.doesNotMatch(toPlainText(work.document), /RETAINAGE|original contract under which/);
});

test("TX retainage affidavit: months, notices and the contract end are required", () => {
  const { workMonths: _m, noticesSent: _n, originalContractEnded: _e, ...bare } = RETAINAGE;
  const r = renderNotice(txLienAffidavit({ retainage: true }), bare);
  assert.equal(r.ok, false);
  if (!r.ok)
    assert.deepEqual(r.errors.map((e) => e.field).sort(), [
      "noticesSent",
      "originalContractEnded",
      "workMonths",
    ]);
  for (const amountClaimed of ["$0.00", "none"]) {
    const z = renderNotice(txLienAffidavit({ retainage: true }), { ...RETAINAGE, amountClaimed });
    assert.equal(z.ok, false, amountClaimed);
  }
});

test("TX retainage affidavit: every phrase its notes quote is in §§ 53.052, 53.054, 53.057 or 53.254", () => {
  const both = `${STATUTE} ${NOTICES}`;
  let quotes = 0;
  for (const note of txLienAffidavit({ retainage: true, homestead: true }).notes) {
    for (const m of note.matchAll(/"([^"]+)"/g)) {
      const q = normalize((m[1] ?? "").replace(/\\'/g, "'"));
      assert.ok(both.includes(q), `quoted but not in the statute: ${q}`);
      quotes++;
    }
  }
  assert.ok(quotes >= 10, `expected the notes to quote the statute, got ${quotes}`);
  assert.ok(NOTICES.includes("claiming a lien for retainage must file an affidavit"));
});
