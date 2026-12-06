// The LICENSE is all rights reserved (source visible). No page, README row or
// manifest may describe this venture's own code as MIT. Third-party corpora
// that are MIT (GeometryGym, ifcJSON) are named elsewhere and are fine.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

test("own-licence claims match LICENSE", () => {
  assert.match(read("LICENSE"), /All rights reserved/);
  assert.doesNotMatch(read("VENTURE.yaml"), /\bMIT\b/);
  assert.doesNotMatch(read("index.html"), /\bMIT\b/);
  assert.doesNotMatch(read("ci.mjs"), /\(MIT\)/);
  const row = read("README.md").split("\n").find((l) => l.startsWith("| **IDS Model Check**"));
  assert.ok(row, "README product row");
  assert.doesNotMatch(row, /\bMIT\b/);
});
