// The self-host image: a digest-pinned Alpine base with npm and its bundled
// dependencies removed (code-scanning alerts #1808-#1823), and a server that
// needs nothing npm would install.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../", import.meta.url);
const dockerfile = readFileSync(new URL("Dockerfile", dir), "utf8");

test("the base image is node:22-alpine pinned by digest, not the Debian 12 slim tag", () => {
  const from = dockerfile.match(/^FROM\s+(\S+)/m)[1];
  assert.match(from, /^node:22-alpine@sha256:[0-9a-f]{64}$/);
});

test("the runtime image drops npm, corepack and yarn, whose bundled deps carry CVEs", () => {
  const rm = dockerfile.match(/^RUN rm -rf ((?:.*\\\n)*.*)$/m);
  assert.ok(rm, "expected a RUN rm -rf step");
  for (const path of ["/usr/local/lib/node_modules/npm", "/usr/local/lib/node_modules/corepack",
    "/usr/local/bin/npm", "/usr/local/bin/npx", "/usr/local/bin/corepack", "/usr/local/bin/yarn"]) {
    assert.ok(rm[1].includes(path), `missing ${path}`);
  }
  const fromAt = dockerfile.search(/^FROM /m), rmAt = dockerfile.search(/^RUN rm -rf /m);
  assert.ok(fromAt < rmAt && rmAt < dockerfile.search(/^USER /m), "npm must be removed after FROM and before USER");
});

test("every server module imports only node: built-ins or local files, so the image needs no npm install", () => {
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".mjs"))) {
    const src = readFileSync(new URL(name, dir), "utf8");
    for (const [, spec] of src.matchAll(/(?:^|\n)\s*(?:import|export)\b[^;'"]*?from\s+["']([^"']+)["']/g)) {
      assert.ok(spec.startsWith("node:") || spec.startsWith("./"), `${name} imports ${spec}`);
    }
    for (const [, spec] of src.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
      assert.ok(spec.startsWith("node:") || spec.startsWith("./"), `${name} dynamically imports ${spec}`);
    }
  }
  const pkg = JSON.parse(readFileSync(new URL("package.json", dir), "utf8"));
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0, "package.json has runtime dependencies");
  assert.doesNotMatch(dockerfile.replace(/^RUN rm -rf (?:.*\\\n)*.*$/m, ""), /\bnpm\b|\bnpx\b/);
});
