import assert from "node:assert/strict";
import { it } from "node:test";
import * as costs from "../src/costs.ts";
import * as entry from "../src/index.ts";
import * as money from "../src/money.ts";
import * as oauth from "../src/oauth.ts";
import * as port from "../src/port.ts";
import * as qbo from "../src/qbo.ts";
import * as retainage from "../src/retainage.ts";

// The package entry the apps import. No other test loaded it, so a broken re-export passed this
// suite (red team, 2026-11-29: six syntax-error mutants of index.ts escaped).
it("the package entry re-exports every runtime export of each module", () => {
  const modules = { costs, money, oauth, port, qbo, retainage };
  for (const [file, mod] of Object.entries(modules)) {
    for (const [name, value] of Object.entries(mod)) {
      assert.equal((entry as Record<string, unknown>)[name], value, `${file}.ts: ${name}`);
    }
  }
  assert.equal(typeof entry.FakeAccountingSync, "function");
  assert.ok(Object.keys(entry).length > 10);
});
