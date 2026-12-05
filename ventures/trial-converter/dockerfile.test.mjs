// The image ships without npm/corepack/yarn: the server needs only Node
// built-ins and the files the Dockerfile copies, and npm's bundled
// dependencies carry the node:22-alpine CVEs (code-scanning #1749-#1757;
// tar 7.5.22, #1959-#1960).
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
  // Base-image openssl lagged its fix (code-scanning #1859-#1860); an upgrade
  // in the first RUN keeps system libraries current on every rebuild.
  const runs = [...dockerfile.matchAll(/^RUN (.+)$/gm)].map((m) => m[1]);
  assert.ok(runs.length > 0, "a RUN line");
  assert.match(runs[0], /^apk upgrade --no-cache\b/, "first RUN upgrades apk packages");
});

test("every copied module imports only node: built-ins or other copied files", () => {
  const copy = dockerfile.match(/^COPY (.+) \.\/$/m);
  assert.ok(copy, "COPY line");
  const files = copy[1].split(/\s+/);
  for (const f of files) {
    const src = fs.readFileSync(new URL(f, here), "utf8");
    for (const m of src.matchAll(/(?:^|\n)\s*import\s[^;]*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)) {
      const spec = m[1] || m[2];
      if (spec.startsWith("node:")) continue;
      assert.ok(spec.startsWith("./") && files.includes(spec.slice(2)), `${f} imports ${spec}, which the image would not have`);
    }
  }
});
