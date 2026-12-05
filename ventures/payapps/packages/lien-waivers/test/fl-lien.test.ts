import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  FL_CLAIM_OF_LIEN_ID,
  FL_LIEN_WARNING,
  flClaimOfLien,
  flLienRecordBy,
  flLienServeBy,
  noticeForms,
  placeholdersOf,
  renderNotice,
  toPlainText,
} from "../src/index.ts";

// Fla. Stat. § 713.08 from the Florida Senate's 2026 Florida Statutes, fetched 2026-12-01 (see the
// file's header).
const LINES = readFileSync(new URL("../sources/fl-713-08.txt", import.meta.url), "utf8")
  .split("\n")
  .filter((l) => !l.startsWith("#"));
const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
const ALL = normalize(LINES.join(" "));

// The form: from "WARNING!" to the sentence after it about negligent omissions.
const FORM_START = "WARNING! THIS LEGAL DOCUMENT";
const FORM_END = "However, the negligent inclusion";
// A date's blank is "____, (year)": the filled date ("March 3, 2026") carries its own comma, so the
// pair counts as one blank.
const FORM = ALL.slice(ALL.indexOf(FORM_START), ALL.indexOf(FORM_END)).replace(
  /on ____, \(year\) /g,
  "on ____",
);
// Captions the statute prints in place of a blank, and the "$" printed before the amounts' blanks
// (the filled amount carries its own "$").
const CAPTIONS = [
  "(Legal description of real property)",
  "(year)",
  "(Signature)",
  "(name of person making statement)",
  "(Signature of Notary Public - State of Florida)",
  "(Print, Type, or Stamp Commissioned Name of Notary Public)",
];
const stripBlanks = (s: string) => {
  let out = s.replace(/_{2,}/g, " ").replaceAll("$", " ");
  for (const c of CAPTIONS) out = out.replaceAll(c, " ");
  return normalize(out.replace(/\{\{\w+\}\}/g, " ")).replace(/ ([.,;:)])/g, "$1");
};

const DATA = {
  notaryState: "Florida",
  notaryCounty: "Hillsborough",
  affiant: "Maria Lopez, President",
  lienorName: "Sunshine Electric LLC",
  lienorAddress: "77 N Franklin St, Tampa, FL 33602",
  contractedWith: "Gulf Coast Builders Inc.",
  workDescription: "Electrical rough-in and finish, labor and materials",
  propertyCounty: "Hillsborough",
  propertyDescription: "Lot 4, Block 2, Bayshore Commons, Plat Book 101, Page 22",
  owner: "Bayshore Dental Holdings LLC",
  totalValue: "$186,400.00",
  amountUnpaid: "$48,250.00",
  firstFurnishedOn: "2026-03-03",
  lastFurnishedOn: "2026-09-18",
  ntoServedOn: "2026-03-20",
  ntoServedBy: "certified mail 9407 1118 9876 5432 1012 34",
};

test("FL claim of lien: the whole § 713.08(3) form is printed word for word, in order, nothing added", () => {
  const f = flClaimOfLien();
  assert.ok(FORM.length > 1500, "form slice found in the snapshot");
  for (const c of CAPTIONS) assert.ok(FORM.includes(c), `caption missing from snapshot: ${c}`);
  const printed = f.body
    .flatMap((b) => {
      if (b.type === "signature") return (b.lines ?? []).map((l) => l.value);
      if (b.type === "field") return [b.label, b.value];
      return "text" in b ? [b.text] : [];
    })
    .join(" ");
  assert.equal(stripBlanks(printed), stripBlanks(FORM));
});

test("FL claim of lien: the warning comes first, the captions label the blanks", () => {
  const f = flClaimOfLien();
  assert.ok(ALL.includes(FL_LIEN_WARNING));
  assert.deepEqual(
    f.body.slice(0, 3).map((b) => b.type),
    ["notice", "notice", "title"],
  );
  const sigs = f.body.flatMap((b) =>
    b.type === "signature" ? (b.lines ?? []).map((l) => `(${l.label})`) : [],
  );
  assert.deepEqual(sigs, [
    "(Signature)",
    "(Signature of Notary Public - State of Florida)",
    "(Print, Type, or Stamp Commissioned Name of Notary Public)",
  ]);
  const label = f.fields.find((x) => x.key === "propertyDescription")?.label;
  assert.equal(`(${label})`, CAPTIONS[0]);
});

test("FL claim of lien: every phrase the notes quote is in § 713.08 as published", () => {
  const f = flClaimOfLien();
  let quotes = 0;
  for (const note of f.notes) {
    for (const m of note.matchAll(/"([^"]+)"/g)) {
      const q = normalize(m[1] ?? "").replace(/\.\.\.\)$/, "");
      // The two capacities are quoted as the form prints them, its agent blank shortened to "...".
      const probe = q.startsWith("(the agent of the lienor herein")
        ? "(the agent of the lienor herein"
        : q;
      assert.ok(ALL.includes(probe), `not in § 713.08: ${q}`);
      quotes++;
    }
  }
  assert.ok(quotes >= 10, `quotes: ${quotes}`);
  assert.ok(ALL.includes("not later than 90 days after the final furnishing"));
  assert.ok(ALL.includes("before recording or within 15 days after recording"));
});

test("FL claim of lien: placeholders declared; not offered as a preliminary notice", () => {
  const f = flClaimOfLien();
  const declared = new Set(f.fields.map((x) => x.key));
  for (const k of placeholdersOf(f.body)) assert.ok(declared.has(k), k);
  for (const k of declared) {
    assert.ok(placeholdersOf(f.body).has(k), `field never printed: ${k}`);
  }
  assert.equal(f.id, FL_CLAIM_OF_LIEN_ID);
  assert.ok(!noticeForms("FL").some((n) => n.id === FL_CLAIM_OF_LIEN_ID));
  assert.equal(f.citation.verification.status, "verified");
});

test("FL claim of lien renders the job's values; blank service lines print rules", () => {
  const r = renderNotice(flClaimOfLien(), DATA);
  assert.ok(r.ok, JSON.stringify(!r.ok && r.errors));
  const text = toPlainText(r.document);
  assert.match(text, /CLAIM OF LIEN/);
  assert.match(text, /THIS LIEN MAY REMAIN VALID FOR ONE YEAR/);
  assert.match(text, /\(the agent of the lienor herein Sunshine Electric LLC\)/);
  assert.match(text, /in accordance with a contract with Gulf Coast Builders Inc\./);
  assert.match(text, /in Hillsborough County, Florida:/);
  assert.match(
    text,
    /of a total value of \$186,400\.00, of which there remains unpaid \$48,250\.00/,
  );
  assert.match(
    text,
    /first of the items on March 3, 2026, and the last of the items on September 18, 2026;/,
  );
  assert.match(text, /notice to owner on March 20, 2026, by certified mail/);
  assert.match(text, /on the contractor on _{8,}, by _{8,}/);
  assert.ok(r.document.disclaimers.some((d) => /not legal advice/i.test(d)));
});

test("FL claim of lien refuses a missing owner, a bad amount, unpaid over total, and dates out of order", () => {
  const f = flClaimOfLien();
  const fail = (patch: Record<string, string>, field: string) => {
    const r = renderNotice(f, { ...DATA, ...patch });
    assert.equal(r.ok, false, JSON.stringify(patch));
    assert.ok(!r.ok && r.errors.some((e) => e.field === field), JSON.stringify(!r.ok && r.errors));
  };
  fail({ owner: "" }, "owner");
  fail({ propertyDescription: "" }, "propertyDescription");
  fail({ amountUnpaid: "none" }, "amountUnpaid");
  fail({ amountUnpaid: "$0.00" }, "amountUnpaid");
  fail({ totalValue: "lots" }, "totalValue");
  fail({ amountUnpaid: "$200,000.00" }, "amountUnpaid");
  fail({ lastFurnishedOn: "2026-02-01" }, "lastFurnishedOn");
  fail({ firstFurnishedOn: "March 3" }, "firstFurnishedOn");
  assert.ok(renderNotice(f, { ...DATA, amountUnpaid: "$186,400.00" }).ok);
});

test("FL claim of lien reports every cross-check error at once, and accepts a one-day job", () => {
  const f = flClaimOfLien();
  // A bad amount must not hide dates out of order: the user fixes both in one pass.
  const r = renderNotice(f, { ...DATA, totalValue: "lots", lastFurnishedOn: "2026-02-01" });
  assert.equal(r.ok, false);
  const fields = !r.ok ? r.errors.map((e) => e.field).sort() : [];
  assert.deepEqual(fields, ["lastFurnishedOn", "totalValue"]);
  // One bad amount is one error: no "more than the total" on top of it, even when it parses.
  const one = renderNotice(f, { ...DATA, amountUnpaid: "$500,000.001" });
  assert.equal(!one.ok && one.errors.length, 1, JSON.stringify(!one.ok && one.errors));
  // Furnished on a single day: first and last are the same date, which is valid.
  const sameDay = renderNotice(f, {
    ...DATA,
    firstFurnishedOn: DATA.lastFurnishedOn,
    lastFurnishedOn: DATA.lastFurnishedOn,
  });
  assert.ok(sameDay.ok, JSON.stringify(!sameDay.ok && sameDay.errors));
});

test("FL claim of lien dates: 90 days to record, 15 days after recording to serve, calendar days", () => {
  assert.equal(flLienRecordBy("2026-09-18"), "2026-12-17");
  // Across a leap day and a year end; a Saturday 90th day is not moved.
  assert.equal(flLienRecordBy("2027-12-01"), "2028-02-29");
  assert.equal(flLienRecordBy("2026-10-03"), "2027-01-01");
  assert.equal(flLienServeBy("2026-12-17"), "2027-01-01");
  assert.throws(() => flLienRecordBy("2026-9-18"), RangeError);
  assert.throws(() => flLienServeBy(""), RangeError);
});
