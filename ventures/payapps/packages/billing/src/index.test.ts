// The package entry ("exports": {".": "./src/index.ts"}) is what every app imports, yet until
// 2026-12-05 no test loaded it: the red team turned each `export *` line into a syntax error and
// all eight mutants passed the package's suite. This test loads the barrel and checks that every
// module it names is re-exported whole, the same value under the same name. index.ts differs per
// product (check_billing_copies.py allows it), so the test reads the file instead of a fixed list.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it as test } from "node:test";
import * as barrel from "./index.ts";

const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
const lines = source.split("\n").filter((l: string) => l.trim() && !l.trim().startsWith("//"));
const targets = [...source.matchAll(/^export \* from "(\.\/[\w.-]+\.ts)";$/gm)].map(
  (m) => m[1] ?? "",
);

test("billing index: every non-comment line is a plain `export * from` of a sibling module", () => {
  assert.ok(targets.length > 0, "index.ts re-exports nothing");
  assert.equal(targets.length, lines.length, `unexpected lines in index.ts:\n${lines.join("\n")}`);
  assert.equal(new Set(targets).size, targets.length, "a module is re-exported twice");
});

test("billing index: each module's exports reach the package entry unchanged", async () => {
  const entry = barrel as Record<string, unknown>;
  for (const target of targets) {
    const mod = (await import(target)) as Record<string, unknown>;
    const names = Object.keys(mod);
    assert.ok(names.length > 0, `${target} exports nothing`);
    for (const name of names) {
      assert.ok(name in entry, `${name} from ${target} is missing from index.ts`);
      assert.equal(entry[name], mod[name], `${name} from ${target} is shadowed in index.ts`);
    }
  }
});
