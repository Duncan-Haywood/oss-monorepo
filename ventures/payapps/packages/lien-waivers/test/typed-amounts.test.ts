// Every field a form takes as typed text but that names an amount must be checked, or be listed
// here with the reason it is free text. The red-team run of 2026-11-30 found the Texas lien
// affidavit printing "1e5" and "0x10" as sworn amounts and the Miller Act notice printing "$0.00":
// both were "text" fields, which the shared validator only checks for length. Money fields typed
// "money" (integer cents) are checked by validate.ts and are not this test's concern.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { checkClaimAmount } from "../src/validate.ts";

const SRC = new URL("../src/", import.meta.url);
const AMOUNT = /amount|cents|\bsum\b|due|balance|unpaid|owed|paid/i;

/** Text amount fields that are free text on purpose, with why. */
const FREE_TEXT: Record<string, string> = {
  "ca.ts:priorUnpaidAmounts":
    "Civil Code § 8132 lists one or more prior unpaid progress payments; the form prints whatever list the claimant gives.",
  "ma.ts:paymentAmountWords": "The amount spelled out in words, which no number pattern fits.",
  "fl-final-affidavit.ts:lienorsDue":
    "A list of lienors, one per line: parseLienorsDue runs checkClaimAmount on each line's amount (test/fl-final-affidavit.test.ts).",
};

function typedAmountFields(): { file: string; key: string; label: string }[] {
  const out: { file: string; key: string; label: string }[] = [];
  for (const file of readdirSync(SRC).filter((f) => f.endsWith(".ts"))) {
    const src = readFileSync(new URL(file, SRC), "utf8");
    const patterns = [
      /\bf\(\s*"(\w+)",\s*"([^"]*)",\s*"(?:text|multiline)"/g,
      /key:\s*"(\w+)",\s*label:\s*"([^"]*)",\s*type:\s*"(?:text|multiline)"/g,
    ];
    for (const re of patterns) {
      for (const m of src.matchAll(re)) {
        const [, key = "", label = ""] = m;
        if (AMOUNT.test(`${key} ${label}`)) out.push({ file, key, label });
      }
    }
  }
  return out;
}

test("every typed-text amount field is checked by checkClaimAmount or listed as free text", () => {
  const found = typedAmountFields();
  assert.ok(
    found.length >= 4,
    `the scan found ${found.length} fields: the patterns no longer match`,
  );
  for (const { file, key, label } of found) {
    const id = `${file}:${key}`;
    if (id in FREE_TEXT) continue;
    const src = readFileSync(new URL(file, SRC), "utf8");
    assert.match(
      src,
      new RegExp(`checkClaimAmount\\([^)]*"${key}"`),
      `${id} ("${label}") is typed text but nothing checks it reads as an amount: call checkClaimAmount in the form's crossCheck, or list it in FREE_TEXT with the reason`,
    );
  }
  for (const id of Object.keys(FREE_TEXT)) {
    assert.ok(
      found.some((f) => `${f.file}:${f.key}` === id),
      `FREE_TEXT lists ${id}, which no longer exists`,
    );
  }
});

test("checkClaimAmount: dollars and cents, more than zero; blank is left to the required check", () => {
  for (const ok of ["$48,250.00", "48250", "$0.01", "$ 1,000,000", "  $5.5  ", ""]) {
    assert.deepEqual(checkClaimAmount(ok, "a", "A"), [], ok);
  }
  for (const bad of ["$0", "0.00", "-5", "$-5", "1e5", "0x10", "1,2,3", "$1.234", "5.", "five"]) {
    const e = checkClaimAmount(bad, "a", "A");
    assert.equal(e.length, 1, bad);
    assert.equal(e[0]?.code, "INVALID_MONEY", bad);
  }
});
