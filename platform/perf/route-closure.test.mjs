// route-closure.mjs on a throwaway built-assets fixture.
// Run: node --test platform/perf/route-closure.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { routeClosures } from './route-closure.mjs';

test('a route counts the entry, its own chunk and what they import, once each', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'closure-'));
  const files = {
    'index-AAAAAAAA.js': 'import{a}from"./shared-BBBBBBBB.js";const r=()=>import(`./org-CCCCCCCC.js`);',
    'shared-BBBBBBBB.js': 'export const a=1;',
    'org-CCCCCCCC.js': 'import{a}from"./shared-BBBBBBBB.js";import{p}from"./insurance-DDDDDDDD.js";',
    'insurance-DDDDDDDD.js': 'import"./shared-BBBBBBBB.js";export const p=2;',
    'unused-EEEEEEEE.js': 'export const z=3;',
  };
  for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(d, f), s);
  const gz = (f) => gzipSync(files[f], { level: 9 }).length;
  const r = routeClosures(d);
  assert.equal(r.entry.gzBytes, gz('index-AAAAAAAA.js') + gz('shared-BBBBBBBB.js'));
  assert.deepEqual(r.routes.map((x) => x.route), ['org']);
  assert.equal(r.routes[0].gzBytes, r.entry.gzBytes + gz('org-CCCCCCCC.js') + gz('insurance-DDDDDDDD.js'));
  assert.deepEqual(r.routes[0].adds.sort(), ['insurance', 'org']);
  assert.equal(r.total.files, 5);
});
