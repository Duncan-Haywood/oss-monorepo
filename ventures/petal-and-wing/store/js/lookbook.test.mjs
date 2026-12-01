// Tests for the lookbook's pure helpers. Run: node --test store/js/lookbook.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog } from '../lib/catalog.mjs';
import { AI_LABEL } from '../lib/images.mjs';
import { entries, view, parseCat, figureHTML, EMPTY_NOTE } from './lookbook.js';

const FLAT = '<svg viewBox="0 0 10 10"><path d="M0 0L10 10" onclick="x()"/><script>alert(1)</script></svg>';
const cat = loadCatalog({
  apparel: [
    { id: 'wrap-dress', name: 'Wrap <b>dress</b>', category: 'dress', occasion: ['evening'], flats: { front: FLAT } },
    { id: 'blazer', name: 'Blazer', category: 'suit', occasion: ['work'], flats: { front: FLAT } },
    { id: 'tee', name: 'Tee', category: 'top', occasion: [], flats: { front: FLAT } },
  ],
});

const images = {
  images: {
    'wrap-dress': {
      model: { src: 'img/wrap-dress-model.png', alt: 'Wrap dress in plum', model: 'pw-custom-v2' },
      product: { src: 'javascript:alert(1)' },
      tryon: { src: 'img/client.png' },
    },
    'blazer-product': 'img/blazer-product.png',
  },
};

test('entries: AI images only, tryon and unsafe src left out', () => {
  const { mode, entries: list } = entries(cat, images);
  assert.equal(mode, 'ai');
  assert.deepEqual(list.map((e) => `${e.piece.id}:${e.kind}`), ['wrap-dress:model', 'blazer:product']);
});

test('entries: empty images.json falls back to flats', () => {
  for (const imgs of [null, { images: {} }, { _note: 'x', images: {} }]) {
    const { mode, entries: list } = entries(cat, imgs);
    assert.equal(mode, 'flats');
    assert.equal(list.length, 3);
    for (const e of list) {
      assert.equal(e.img.ai, false);
      assert.doesNotMatch(e.img.svg, /script|onclick/i);
    }
  }
  assert.match(EMPTY_NOTE, /generated per collection/);
});

test('view filters by category and counts every category', () => {
  const { entries: list } = entries(cat, null);
  const { shown, counts } = view(list, 'suit');
  assert.deepEqual(shown.map((e) => e.piece.id), ['blazer']);
  assert.deepEqual(counts, { all: 3, dress: 1, suit: 1, top: 1 });
  assert.equal(view(list, '').shown.length, 3);
});

test('parseCat only accepts known categories', () => {
  assert.equal(parseCat('?cat=dress', ['dress', 'top']), 'dress');
  assert.equal(parseCat('?cat=<x>', ['dress']), '');
  assert.equal(parseCat('', ['dress']), '');
});

test('every AI figure is badged, escaped and credits the model', () => {
  const { entries: list } = entries(cat, images);
  for (const e of list) {
    const html = figureHTML(e);
    assert.ok(html.includes(`<span class="ai-badge">${AI_LABEL}</span>`));
    assert.ok(html.includes('alt="AI visualisation'));
    assert.doesNotMatch(html, /<b>/);
  }
  assert.match(figureHTML(list[0]), /image model pw-custom-v2/);
  assert.doesNotMatch(figureHTML(list[1]), /image model/);
});

test('flat figures carry the flat label and no AI badge', () => {
  const html = figureHTML(entries(cat, null).entries[0]);
  assert.match(html, /flat-label/);
  assert.doesNotMatch(html, /ai-badge/);
  assert.doesNotMatch(html, /<script|onclick/i);
});
