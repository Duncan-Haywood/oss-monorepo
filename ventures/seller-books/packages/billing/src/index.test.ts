import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import * as barrel from "./index.ts";

// Every paid app imports this package through src/index.ts (the `@billing` alias), yet until
// 2026-12-03 no test in any of the five copies loaded it: the red team turned each
// `export * from` line into a syntax error and all eight mutants passed the package suite.
// A second, quieter failure is the reason for the name check: when two re-exported modules
// export the same name, ESM drops it from `export *` without an error, and an app that imports
// it gets a link-time failure (or `undefined` through a namespace import).
const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
const starLines = source.split("\n").filter((l) => l.startsWith("export "));
const modules = [...source.matchAll(/^export \* from "(\.\/[\w.-]+\.ts)";$/gm)].map(
  (m) => m[1] as string,
);

describe("src/index.ts (the package entry every app imports)", () => {
  it("loads and re-exports only whole modules", () => {
    assert.ok(modules.length > 0, "no `export * from` lines found");
    assert.deepEqual(
      starLines,
      modules.map((m) => `export * from "${m}";`),
    );
  });

  it("hands every name of every re-exported module through, unambiguously", async () => {
    const owner = new Map<string, string>();
    for (const m of modules) {
      const mod = (await import(m)) as Record<string, unknown>;
      for (const [name, value] of Object.entries(mod)) {
        const prior = owner.get(name);
        assert.equal(
          prior,
          undefined,
          `${name} is exported by both ${prior} and ${m}; export * drops it`,
        );
        owner.set(name, m);
        assert.ok(name in barrel, `${name} from ${m} is missing from the barrel`);
        assert.equal((barrel as Record<string, unknown>)[name], value, `${name} from ${m}`);
      }
    }
    assert.deepEqual(Object.keys(barrel).sort(), [...owner.keys()].sort());
  });
});
