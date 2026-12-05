import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { venturePageCandidates, readVenturePage } from './venture-page.mjs';
import { ENTRY_OVERRIDES } from '../pages/build.mjs';

test('an overridden venture resolves to its nested entry, as the site build does', () => {
  for (const [slug, dir] of Object.entries(ENTRY_OVERRIDES)) {
    assert.deepEqual(venturePageCandidates('/r', slug), [path.join('/r', 'ventures', slug, dir, 'index.html')]);
  }
});

test('other ventures try the root page first, then site/', () => {
  const c = venturePageCandidates('/r', 'some-tool');
  assert.equal(c[0], path.join('/r', 'ventures', 'some-tool', 'index.html'));
  assert.ok(c.includes(path.join('/r', 'ventures', 'some-tool', 'site', 'index.html')));
});

test('a slug named like an Object.prototype key is not treated as an override', () => {
  assert.equal(venturePageCandidates('/r', 'constructor')[0], path.join('/r', 'ventures', 'constructor', 'index.html'));
});

test('readVenturePage returns the first page that exists, or null', async () => {
  const files = { [path.join('/r', 'ventures', 'x', 'site', 'index.html')]: '<h1>x</h1>' };
  const fs = { readFile: async (p) => { if (p in files) return files[p]; throw new Error('ENOENT'); } };
  assert.equal(await readVenturePage(fs, '/r', 'x'), '<h1>x</h1>');
  assert.equal(await readVenturePage(fs, '/r', 'nope'), null);
});
