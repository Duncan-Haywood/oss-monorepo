import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// Code-scanning alerts #1743-#1797: node:22-slim and nginx:alpine carried
// fixable high CVEs (libxml2, linux-pam, zstd, npm's bundled sigstore,
// brace-expansion, pacote, picomatch). Keep the compose stack on bases with no
// npm and no libxml2, pinned by digest so a tag cannot be repointed.
const compose = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../../../../docker-compose.yml"),
  "utf8",
);
const images = [...compose.matchAll(/^\s*image:\s*(\S+)/gm)].map((m) => m[1] ?? "");

test("every compose image is pinned by digest", () => {
  assert.ok(images.length >= 2);
  for (const ref of images) assert.match(ref, /@sha256:[0-9a-f]{64}$/, ref);
});

test("docs uses nginx alpine-slim, analytics-sync uses distroless node", () => {
  assert.ok(images.some((r) => r.startsWith("nginx:") && r.includes("-alpine-slim@")));
  assert.ok(images.some((r) => r.startsWith("gcr.io/distroless/nodejs22-")));
  assert.ok(!images.some((r) => /^node:/.test(r)), "official node images bundle npm and its CVEs");
});

test("analytics-sync runs tsx without a shell, corepack or pnpm", () => {
  assert.doesNotMatch(compose, /corepack|sh -c|pnpm exec/);
  assert.match(compose, /node_modules\/tsx\/dist\/cli\.mjs/);
});
