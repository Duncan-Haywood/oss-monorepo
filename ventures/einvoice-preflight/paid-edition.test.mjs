import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PAID_EDITION_NOTE, PAGES_WITH_NOTE } from "./paid-edition.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");

test("each buyer-facing English page carries the paid-edition note once", () => {
  for (const f of PAGES_WITH_NOTE) {
    assert.equal(read(f).split(PAID_EDITION_NOTE).length - 1, 1, `${f}: add PAID_EDITION_NOTE before the FAQ`);
  }
});

test("the note promises no price and nothing on sale, and links the early-access page", () => {
  assert.match(PAID_EDITION_NOTE, /Nothing is on sale yet/);
  assert.match(PAID_EDITION_NOTE, /no price to promise/);
  assert.doesNotMatch(PAID_EDITION_NOTE, /€|\$\d/);
  assert.match(PAID_EDITION_NOTE, /href="https:\/\/marisstella\.app\/industries\/eu-e-invoicing\/"/);
});

test("pages for countries the paid edition does not serve stay without it", () => {
  for (const f of ["italy-sdi-e-invoice-mandate.html", "india-gst-e-invoice-mandate.html", "sdi-error-codes.html"]) {
    assert.ok(!read(f).includes(PAID_EDITION_NOTE), f);
  }
});

test("the audit-pack page names the hosted workspace beside the one-off pack", () => {
  const html = read("audit-pack-for-accountants.html");
  assert.equal((html.match(/hosted workspace for firms with many clients/g) || []).length, 2);
});
