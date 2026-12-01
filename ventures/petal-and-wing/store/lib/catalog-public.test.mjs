// The public catalogue (store/data/catalog.json, built by store/build.mjs)
// must carry no reference links, inspiration notes, brand names or
// undocumented environmental claims in any field the store renders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { toStorePiece, publicText } from '../build.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const cat = JSON.parse(readFileSync(join(HERE, '..', 'data', 'catalog.json'), 'utf8'));

const BRANDS = ['chanel', 'hermès', 'hermes', 'birkin', 'gucci', 'dior', 'louis vuitton', 'prada', 'louboutin', 'manolo', 'nike', 'swoosh', 'pinterest'];

function* strings(v, path) {
  if (typeof v === 'string') yield [path, v];
  else if (Array.isArray(v)) for (const x of v) yield* strings(x, path);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'flats') yield* strings(x, `${path}.${k}`);
}

test('catalog.json has no inspiration notes, links or brand names', () => {
  assert.ok(cat.apparel.length > 0);
  for (const p of cat.apparel) {
    assert.ok(!('inspirationNote' in p), `${p.id} carries inspirationNote`);
    for (const [path, s] of strings(p, p.id)) {
      const low = s.toLowerCase();
      assert.ok(!/https?:\/\//.test(low), `${path}: ${s}`);
      for (const b of BRANDS) assert.ok(!new RegExp(`\\b${b}\\b`).test(low), `${path} names ${b}: ${s}`);
    }
  }
});

test('environmental claims are stated as subject to documentation', () => {
  for (const p of cat.apparel) {
    for (const [path, s] of strings(p, p.id)) {
      if (/\b(organic|recycled|regenerated|certified)\b/i.test(s)) assert.match(s, /supplier documents it/, path);
    }
  }
  assert.equal(publicText('Organic certified poplin'), 'Organic cotton poplin (only where the supplier documents it)');
  assert.equal(publicText('see https://example.com/pin/1 here'), 'see here');
});

test('toStorePiece drops inspiration and keeps flats untouched', () => {
  const sp = toStorePiece({ id: 'X-1', name: 'X', category: 'tops', inspiration: { source: 'https://pinterest.com/pin/1' }, flats: { front: '<svg xmlns="http://www.w3.org/2000/svg"/>' } });
  assert.ok(!('inspirationNote' in sp));
  assert.equal(sp.flats.front, '<svg xmlns="http://www.w3.org/2000/svg"/>');
});
