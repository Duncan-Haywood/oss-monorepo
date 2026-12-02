import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');

// Closest sibling: the same tech-pack-to-garment job, but made to one
// person's measurements instead of printed on a stock blank. Without an
// explicit one-hop link a crawler on this page may never reach the store.
test('index links one hop to the for-leya made-to-measure store', () => {
  assert.match(html, /href="\.\.\/for-leya\/"/, 'index must link ../for-leya/');
  assert.match(html, /made-to-measure wardrobe/i);
});
