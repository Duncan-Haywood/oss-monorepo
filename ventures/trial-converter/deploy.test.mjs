import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Continuation lines joined, so each instruction is one line.
const dockerfile = readFileSync(new URL("./Dockerfile", import.meta.url), "utf8").replace(/\\\n\s*/g, "");

test("the runtime image drops npm and corepack, whose bundled deps carry CVEs", () => {
  const rm = dockerfile.match(/^RUN rm -rf (.*)$/m);
  assert.ok(rm, "expected a RUN rm -rf line");
  for (const path of ["/usr/local/lib/node_modules/npm", "/usr/local/lib/node_modules/corepack", "/usr/local/bin/npm", "/usr/local/bin/npx"]) {
    assert.ok(rm[1].includes(path), `missing ${path}`);
  }
});

test("the image copies every module server.mjs imports and never calls npm", () => {
  const copied = dockerfile.match(/^COPY (.+) \.\/$/m)[1].split(/\s+/);
  const server = readFileSync(new URL("./server.mjs", import.meta.url), "utf8");
  for (const [, mod] of server.matchAll(/from "\.\/([\w-]+\.mjs)"/g)) assert.ok(copied.includes(mod), `${mod} not copied`);
  assert.doesNotMatch(dockerfile.replace(/^RUN rm -rf.*$/m, ""), /\bnpm\b|\bnpx\b/);
});
