// Quality audit round 159: the page said no vendor "is named" while naming
// five. A page that names a vendor must not also claim it names none.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const VENDORS = ["7shifts", "When I Work", "Homebase", "Square", "Deputy"];

test("a page that names scheduling vendors does not say none is named", () => {
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  const named = VENDORS.filter((v) => html.includes(v));
  if (named.length) assert.doesNotMatch(html, /none is named/i, `names ${named.join(", ")}`);
});
