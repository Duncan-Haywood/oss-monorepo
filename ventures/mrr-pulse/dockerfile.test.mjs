// The runtime image needs only node: server.mjs imports Node built-ins and the
// files the Dockerfile copies. npm's bundled dependencies and stale Alpine
// packages carried the node:22-alpine CVEs (code-scanning #1974-#2008, #2027).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const here = new URL(".", import.meta.url);
const dockerfile = fs.readFileSync(new URL("Dockerfile", here), "utf8");

test("Dockerfile removes the bundled package managers", () => {
  for (const p of ["/usr/local/lib/node_modules/npm", "/usr/local/lib/node_modules/corepack", "/usr/local/bin/npm", "/usr/local/bin/npx", "/usr/local/bin/yarn"]) {
    assert.ok(dockerfile.includes(p), `Dockerfile should remove ${p}`);
  }
});

test("Dockerfile upgrades Alpine packages before anything else runs", () => {
  const runs = [...dockerfile.matchAll(/^RUN (.+)$/gm)].map((m) => m[1]);
  assert.ok(runs.length > 0, "a RUN line");
  assert.match(runs[0], /^apk upgrade --no-cache\b/, "first RUN upgrades apk packages");
});

test("every copied module imports only node: built-ins or other copied files", () => {
  const copy = dockerfile.match(/^COPY (.+) \.\/$/m);
  assert.ok(copy, "COPY line");
  const copied = new Set(copy[1].split(/\s+/));
  assert.ok(copied.has("server.mjs"));
  for (const file of copied) {
    const src = fs.readFileSync(new URL(file, here), "utf8");
    for (const m of src.matchAll(/(?:from\s+|import\()\s*["']([^"']+)["']/g)) {
      const spec = m[1];
      if (spec.startsWith("node:")) continue;
      assert.ok(spec.startsWith("./") && copied.has(spec.slice(2)), `${file} imports ${spec}, which the image lacks`);
    }
  }
});
