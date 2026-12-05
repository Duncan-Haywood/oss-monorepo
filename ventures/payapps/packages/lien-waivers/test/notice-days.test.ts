import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  AZ_NOTICE_DAYS,
  CA_NOTICE_DAYS,
  FL_NOTICE_DAYS,
  MI_NOTICE_DAYS,
  OH_NOTICE_DAYS,
  TX_RETAINAGE_NOTICE_DAYS,
} from "../src/index.ts";

// Each exported notice deadline, checked against the sentence of the statute it comes from in the
// package's own snapshot (sources/). A red-team run on 2026-11-29 changed MI_NOTICE_DAYS from 20 to
// 21 and every suite stayed green: nothing tied the exported number to § 570.1109(1). This file
// ties every *_NOTICE_DAYS constant the package exports to its statute, so a typo fails the build.

const WORDS: Record<string, number> = {
  twenty: 20,
  "twenty-one": 21,
  thirty: 30,
};

const snapshot = (file: string) =>
  readFileSync(new URL(`../sources/${file}`, import.meta.url), "utf8").replace(/\s+/g, " ");

/** The day count the statute's phrase names: the first number or number word in it. */
function daysIn(phrase: string): number {
  const m = phrase.match(/\b(\d+)(?:th)?\b|\b(twenty-one|twenty|thirty)\b/);
  assert.ok(m, `no day count in ${phrase}`);
  return m[1] ? Number(m[1]) : WORDS[m[2] as string];
}

const CASES: ReadonlyArray<[string, number, string, string]> = [
  [
    "AZ_NOTICE_DAYS",
    AZ_NOTICE_DAYS,
    "az-33-992.txt",
    "not later than twenty days after the claimant has first furnished",
  ],
  [
    "CA_NOTICE_DAYS",
    CA_NOTICE_DAYS,
    "ca-8102-8216.txt",
    "A preliminary notice shall be given not later than 20 days after the claimant has first furnished",
  ],
  ["FL_NOTICE_DAYS", FL_NOTICE_DAYS, "fl-713-06.txt", "not later than 45 days after commencing"],
  [
    "MI_NOTICE_DAYS",
    MI_NOTICE_DAYS,
    "mi-570-1108-1109.txt",
    "within 20 days after furnishing the first labor or material",
  ],
  [
    "OH_NOTICE_DAYS",
    OH_NOTICE_DAYS,
    "oh-1311.txt",
    "within twenty-one days after performing the first labor or work",
  ],
  [
    "TX_RETAINAGE_NOTICE_DAYS",
    TX_RETAINAGE_NOTICE_DAYS,
    "tx-53-notices.txt",
    "the 30th day after the date the claimant's contract is completed",
  ],
];

for (const [name, value, file, phrase] of CASES) {
  test(`${name} matches the statute in sources/${file}`, () => {
    assert.ok(snapshot(file).includes(phrase), `${file} no longer says "${phrase}"`);
    assert.equal(value, daysIn(phrase), `${name} disagrees with "${phrase}"`);
  });
}

test("every exported *_NOTICE_DAYS constant is checked here", async () => {
  const index = await import("../src/index.ts");
  const exported = Object.keys(index)
    .filter((k) => /_NOTICE_DAYS$/.test(k))
    .sort();
  assert.deepEqual(exported, CASES.map(([n]) => n).sort());
});
