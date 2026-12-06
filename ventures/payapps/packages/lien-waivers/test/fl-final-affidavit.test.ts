import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  FL_FINAL_AFFIDAVIT_ID,
  flFinalPaymentAffidavit,
  formatLienorsDue,
  noticeForms,
  parseLienorsDue,
  placeholdersOf,
  renderNotice,
  toPlainText,
} from "../src/index.ts";

// Fla. Stat. § 713.06(3)(d) from the Florida Senate's 2026 Florida Statutes, fetched 2026-12-02 (see
// the file's header).
const LINES = readFileSync(new URL("../sources/fl-713-06-3d.txt", import.meta.url), "utf8")
  .split("\n")
  .filter((l) => !l.startsWith("#"));
const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
const ALL = normalize(LINES.join(" "));

const FORM = ALL.slice(
  ALL.indexOf("CONTRACTOR’S FINAL PAYMENT AFFIDAVIT"),
  ALL.indexOf("The contractor shall have no lien"),
);
// Captions the statute prints in place of a blank.
const CAPTIONS = [
  "(name of affiant)",
  "(title of affiant)",
  "(name of contractor’s business)",
  "(name of owner)",
  "(name of notary public)",
  "(date of expiration of commission)",
];
const stripBlanks = (s: string) => {
  let out = s.replace(/_{2,}/g, " ").replaceAll("$", " ").replaceAll("—", " ");
  for (const c of CAPTIONS) out = out.replaceAll(c, " ");
  return normalize(out.replace(/\{\{\w+\}\}/g, " ")).replace(/ ([.,;:)])/g, "$1");
};

const DATA = {
  notaryCounty: "Orange",
  affiant: "Maria Lopez",
  affiantTitle: "President",
  contractorName: "Lopez Builders LLC",
  owner: "Lake Nona Dental Holdings LLC",
  finalPaymentAmount: "$48,250.00",
  lienorsDue: "Bay Drywall Inc.: $12,400.00\nCentral Florida Electric - $3,150.50",
};

test("FL final payment affidavit: the whole § 713.06(3)(d)1 form, word for word, in order", () => {
  const f = flFinalPaymentAffidavit();
  assert.ok(FORM.length > 1200, "form slice found in the snapshot");
  for (const c of CAPTIONS) assert.ok(FORM.includes(c), `caption missing from snapshot: ${c}`);
  const printed = f.body
    .flatMap((b) => {
      if (b.type === "signature") {
        // Labels that are a statute caption stand in for it; the others are the statute's words.
        return (b.lines ?? []).map((l) => {
          if (CAPTIONS.includes(`(${l.label.toLowerCase()})`)) return "";
          return l.label === "My Commission Expires" ? `${l.label}:` : l.label;
        });
      }
      if (b.type === "field") return [b.label, b.value];
      return "text" in b ? [b.text] : [];
    })
    .join(" ");
  assert.equal(stripBlanks(printed), stripBlanks(FORM));
});

test("FL final payment affidavit: every phrase the notes quote is in § 713.06(3)(d) as published", () => {
  let quotes = 0;
  for (const note of flFinalPaymentAffidavit().notes) {
    for (const m of note.matchAll(/"([^"]+)"/g)) {
      const q = normalize(m[1] ?? "");
      assert.ok(ALL.includes(q), `not in § 713.06(3)(d): ${q}`);
      quotes++;
    }
  }
  assert.ok(quotes >= 7, `quotes: ${quotes}`);
  assert.ok(ALL.includes("at least 5 days before instituting an action"));
});

test("FL final payment affidavit: placeholders declared and printed; not a preliminary notice", () => {
  const f = flFinalPaymentAffidavit();
  const declared = new Set(f.fields.map((x) => x.key));
  const used = placeholdersOf(f.body);
  for (const k of used) assert.ok(declared.has(k), k);
  for (const k of declared) assert.ok(used.has(k), `field never printed: ${k}`);
  assert.equal(f.id, FL_FINAL_AFFIDAVIT_ID);
  assert.ok(!noticeForms("FL").some((n) => n.id === FL_FINAL_AFFIDAVIT_ID));
  assert.equal(f.citation.verification.status, "verified");
});

test("FL final payment affidavit renders the job's values, one unpaid lienor per line", () => {
  const r = renderNotice(flFinalPaymentAffidavit(), DATA);
  assert.ok(r.ok, JSON.stringify(!r.ok && r.errors));
  const text = toPlainText(r.document);
  assert.match(text, /CONTRACTOR’S FINAL PAYMENT AFFIDAVIT/);
  assert.match(text, /personally appeared Maria Lopez, who/);
  assert.match(text, /He or she is the President, of Lopez Builders LLC, which does business/);
  assert.match(text, /pursuant to a contract with Lake Nona Dental Holdings LLC, hereinafter/);
  assert.match(text, /final payment from the Owner in the amount of \$48,250\.00\./);
  assert.match(text, /Bay Drywall Inc\.: \$12,400\.00\nCentral Florida Electric - \$3,150\.50/);
  assert.match(text, /County of: Orange/);
  assert.ok(r.document.disclaimers.some((d) => /not legal advice/i.test(d)));

  const blank = renderNotice(flFinalPaymentAffidavit(), {
    ...DATA,
    affiant: "",
    affiantTitle: "",
    notaryCounty: "",
    lienorsDue: "None",
  });
  assert.ok(blank.ok);
  const t2 = toPlainText(blank.document);
  assert.match(t2, /personally appeared _{8,}, who/);
  assert.match(t2, /AMOUNT DUE\n+None\n/);
});

test("FL final payment affidavit refuses a missing owner, a bad amount and an unreadable lienor line", () => {
  const f = flFinalPaymentAffidavit();
  const fail = (patch: Record<string, string>, field: string) => {
    const r = renderNotice(f, { ...DATA, ...patch });
    assert.equal(r.ok, false, JSON.stringify(patch));
    assert.ok(!r.ok && r.errors.some((e) => e.field === field), JSON.stringify(!r.ok && r.errors));
  };
  fail({ owner: "" }, "owner");
  fail({ contractorName: "" }, "contractorName");
  fail({ finalPaymentAmount: "lots" }, "finalPaymentAmount");
  fail({ finalPaymentAmount: "$0.00" }, "finalPaymentAmount");
  fail({ lienorsDue: "" }, "lienorsDue");
  fail({ lienorsDue: "Bay Drywall Inc." }, "lienorsDue");
  fail({ lienorsDue: "$500.00" }, "lienorsDue");
  fail({ lienorsDue: "Bay Drywall: $0.00" }, "lienorsDue");
  fail({ lienorsDue: "None\nBay Drywall: $10.00" }, "lienorsDue");
});

test("parseLienorsDue and formatLienorsDue", () => {
  assert.equal(parseLienorsDue(""), "none");
  assert.equal(parseLienorsDue(" none. "), "none");
  assert.deepEqual(parseLienorsDue("Bay Drywall Inc.: $12,400.00\n\n  ACME Supply — 950  "), [
    { name: "Bay Drywall Inc.", amount: "$12,400.00" },
    { name: "ACME Supply", amount: "$950" },
  ]);
  // A number inside the name is kept with it; only the last amount is the amount.
  assert.deepEqual(parseLienorsDue("Unit 2 Glass Co. $1,200.00"), [
    { name: "Unit 2 Glass Co.", amount: "$1,200.00" },
  ]);
  assert.throws(() => parseLienorsDue("Bay Drywall"), RangeError);
  assert.equal(formatLienorsDue("none"), "None.");
  assert.equal(
    formatLienorsDue([
      { name: "A", amount: "$1.00" },
      { name: "B", amount: "$2.00" },
    ]),
    "A: $1.00\nB: $2.00",
  );
  // One unpaid lienor is still a lienor: the sworn table must not read "None." (red team 2026-12-06).
  assert.equal(
    formatLienorsDue([{ name: "Bay Drywall Inc.", amount: "$12,400.00" }]),
    "Bay Drywall Inc.: $12,400.00",
  );
});

test("parseLienorsDue refuses a mistyped amount instead of swearing to the tail of it", () => {
  // Red team 2026-12-06: "$12,400.5" parsed as name "A: $12,400." owed "$5", a sworn understatement.
  for (const line of ["A: $12,400.5", "B 1.5", "C $1,20", "D 1,2345.00"]) {
    assert.throws(() => parseLienorsDue(line), RangeError, line);
  }
  // A number that belongs to the name, set off by a space, still stays with the name.
  assert.deepEqual(parseLienorsDue("Lot 12 $500"), [{ name: "Lot 12", amount: "$500" }]);
  assert.deepEqual(parseLienorsDue("Phase 2 1,200.00"), [{ name: "Phase 2", amount: "$1,200.00" }]);
});
