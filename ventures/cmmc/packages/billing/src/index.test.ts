// The package entry (`exports["."]` in package.json) that every app imports. No test loaded it until
// the red-team run of 2026-12-04, when 8 of 8 faults seeded into payapps' copy escaped, a syntax error
// among them, so a broken or emptied entry could ship with the whole suite green. Each copy tailors
// its own re-export list, so this reads that list from the file rather than naming modules.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import * as entry from "./index.ts";

const specifiers = [
  ...readFileSync(new URL("./index.ts", import.meta.url), "utf8").matchAll(
    /^export \* from "(\.\/[\w.-]+\.ts)";$/gm,
  ),
].map((m) => m[1]!);

describe("billing package entry (index.ts)", () => {
  it("re-exports at least the provider port, checkout tokens and entitlements", () => {
    for (const mod of ["./checkout-token.ts", "./entitlement.ts", "./provider.ts"]) {
      assert.ok(specifiers.includes(mod), `index.ts re-exports ${mod}`);
    }
  });

  it("exposes every export of every re-exported module, unshadowed", async () => {
    // `export *` silently drops a name two modules both export, so a clash fails here, not in an app.
    for (const spec of specifiers) {
      const mod = (await import(spec)) as Record<string, unknown>;
      const names = Object.keys(mod);
      assert.ok(names.length > 0, `${spec} exports something`);
      for (const name of names) {
        assert.ok(name in entry, `index.ts exposes ${name} from ${spec}`);
        assert.equal((entry as Record<string, unknown>)[name], mod[name], `${name} is ${spec}'s`);
      }
    }
  });
});
