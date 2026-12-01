import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(root, 'deploy');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const server = fs.readFileSync(path.join(root, 'counter.mjs'), 'utf8');

test('every env var the deploy files set is one counter.mjs reads', () => {
  const used = new Set([...server.matchAll(/process\.env\.([A-Z_]+)/g)].map((m) => m[1]));
  const set = [...read('Dockerfile').matchAll(/\b([A-Z_]{3,})=/g)].map((m) => m[1]);
  set.push(...[...read('compose.yaml').matchAll(/^\s+(COUNTER_ORIGIN):/gm)].map((m) => m[1]));
  assert.ok(set.length >= 3);
  for (const v of set) assert.ok(used.has(v), `${v} is not read by counter.mjs`);
});

test('the image ships counter.mjs with its core module and runs unprivileged on the served port', () => {
  const d = read('Dockerfile');
  assert.match(d, /COPY counter\.mjs core\.mjs/);
  assert.match(d, /USER node/);
  assert.match(d, /PORT=8787/);
  assert.ok(!/npm (i|install|ci)/.test(d), 'counter has no dependencies');
});

test('Caddy proxies to the counter port and keeps no access log', () => {
  const c = read('Caddyfile');
  assert.match(c, /reverse_proxy counter:8787/);
  assert.match(c, /output discard/);
});

test('compose requires both operator inputs and persists the counts volume', () => {
  const y = read('compose.yaml');
  assert.match(y, /COUNTER_ORIGIN:\?/);
  assert.match(y, /COUNTER_HOST:\?/);
  assert.match(y, /counts:\/data/);
});

test('Caddy is built from the pinned module with x/net >= 0.62.0, not pulled as caddy:2-alpine (alert #1665)', () => {
  const y = read('compose.yaml');
  assert.ok(!/image:\s*caddy:/.test(y), 'compose must not pull the upstream caddy image');
  assert.match(y, /dockerfile: Dockerfile\.caddy/);
  const d = read('Dockerfile.caddy');
  const froms = [...d.matchAll(/^FROM\s+(\S+)/gm)].map((m) => m[1]);
  assert.equal(froms.length, 2);
  for (const f of froms) assert.match(f, /@sha256:[0-9a-f]{64}$/, `${f} is not pinned by digest`);
  assert.match(d, /-mod=readonly/);
  assert.match(d, /^USER caddy$/m);
  assert.match(d, /setcap cap_net_bind_service=\+ep \/usr\/bin\/caddy/);
  assert.match(d, /XDG_DATA_HOME=\/data/);
  // alerts #1853-#1856: the runtime stage pulls Alpine's security fixes
  // (OpenSSL 3.5.9-r2) ahead of a rebuilt base, before anything else installs.
  const runtime = d.slice(d.lastIndexOf('\nFROM '));
  const firstRun = runtime.match(/^RUN\s+(.*)$/m);
  assert.ok(firstRun && /^apk upgrade --no-cache\b/.test(firstRun[1]), 'runtime stage must start with apk upgrade --no-cache');
  const mod = read('caddy/go.mod');
  assert.match(mod, /github\.com\/caddyserver\/caddy\/v2 v2\.\d+\.\d+/);
  const net = mod.match(/^replace golang\.org\/x\/net => golang\.org\/x\/net v0\.(\d+)\.\d+$/m)
    || mod.match(/^\s*golang\.org\/x\/net v0\.(\d+)\.\d+/m);
  assert.ok(net && Number(net[1]) >= 62, 'golang.org/x/net must be v0.62.0 or later');
  assert.match(read('caddy/go.sum'), /^golang\.org\/x\/net v0\.62\.0 h1:/m);
  assert.match(read('caddy/main.go'), /caddy\/v2\/modules\/standard/);
});
