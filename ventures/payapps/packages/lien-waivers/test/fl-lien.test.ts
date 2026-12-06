import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  FL_CLAIM_OF_LIEN_ID,
  FL_CONTEST_SUIT_DAYS,
  FL_LIEN_LIFE_YEARS,
  FL_LIEN_WARNING,
  flClaimOfLien,
  flContestSuitBy,
  flLienEnforceBy,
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

test("FL claim of lien: a $0.00 total is one error, not also 'unpaid is more', and dates are still checked", () => {
  const r = renderNotice(flClaimOfLien(), { ...DATA, totalValue: "$0.00" });
  assert.ok(!r.ok);
  assert.deepEqual(!r.ok && r.errors.map((e) => e.field), ["totalValue"]);
  const both = renderNotice(flClaimOfLien(), {
    ...DATA,
    totalValue: "$0.00",
    lastFurnishedOn: "2026-02-01",
  });
  assert.deepEqual(!both.ok && both.errors.map((e) => e.field), ["totalValue", "lastFurnishedOn"]);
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

// § 713.22 from the Florida Senate's 2026 Florida Statutes, fetched 2026-12-06.
const S22 = readFileSync(new URL("../sources/fl-713-22.txt", import.meta.url), "utf8");

test("§ 713.22: the lien's one-year life and the 60 days after a notice of contest", () => {
  assert.ok(
    S22.includes(
      "does not continue for a longer period than 1 year after the claim of lien has been recorded",
    ),
  );
  assert.ok(
    S22.includes(
      "1 year after the recording of an amended claim of lien that shows a later date of final furnishing",
    ),
  );
  assert.ok(
    S22.includes(
      "fails to institute a suit to enforce his or her lien within 60 days after service of such notice is extinguished automatically",
    ),
  );
  assert.ok(
    S22.includes(
      "not enforceable against creditors or subsequent purchasers for a valuable consideration and without notice, unless a notice of lis pendens is recorded",
    ),
  );
  assert.equal(FL_LIEN_LIFE_YEARS, 1);
  assert.equal(FL_CONTEST_SUIT_DAYS, 60);
  assert.equal(flLienEnforceBy("2026-12-06"), "2027-12-06");
  assert.equal(flLienEnforceBy("2027-01-31"), "2028-01-31");
  // A 29 February recording runs to 28 February, never later.
  assert.equal(flLienEnforceBy("2028-02-29"), "2029-02-28");
  assert.equal(flContestSuitBy("2027-03-01"), "2027-04-30");
  assert.equal(flContestSuitBy("2026-11-02"), "2027-01-01");
  assert.throws(() => flLienEnforceBy("2026-2-1"), RangeError);
  assert.throws(() => flContestSuitBy(""), RangeError);
});
