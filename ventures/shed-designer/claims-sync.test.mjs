// Quality audit 2026-12-01 (portfolio/quality/audits/2026-12-01-shed-designer.json): the README
// called the tool MIT while LICENSE reserves all rights, the worked page's og:description said
// 143 pieces where the estimate gives 142, and llms.txt said ten gallery designs where there are
// eleven. These tie each claim to the file that backs it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildShed, PRESETS } from "./model.mjs";
import { estimate } from "./estimate.mjs";
import { GALLERY_DESIGNS } from "./gallery-data.mjs";

const read = (f) => readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen"];

test("README's licence line agrees with LICENSE", () => {
  const reserved = /All rights reserved/.test(read("LICENSE"));
  const readme = read("README.md");
  if (reserved) assert.doesNotMatch(readme, /^MIT\b/m, "README says MIT, LICENSE reserves all rights");
});

test("the worked 8x12 page's piece and board counts, in every meta tag, match estimate()", () => {
  const r = estimate(buildShed(PRESETS["8x12 classic"]()));
  const html = read("shed-plans-with-cut-list.html");
  const counts = [...html.matchAll(/(\d+) (?:framing )?pieces from (\d+) boards/g)];
  assert.ok(counts.length >= 2);
  for (const [, pieces, boards] of counts) assert.deepEqual([Number(pieces), Number(boards)], [r.pieces, r.boards]);
});

test("llms.txt's gallery count matches GALLERY_DESIGNS", () => {
  const m = read("llms.txt").match(/a gallery of (\w+) ready designs/);
  assert.ok(m);
  assert.equal(WORDS.indexOf(m[1]), GALLERY_DESIGNS.length);
});
