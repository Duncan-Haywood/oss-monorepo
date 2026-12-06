import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage } from '../lib/cart.mjs';
import * as u from './usage.js';

const nav = {};
const now = Date.parse('2026-12-01T12:00:00Z');

test('counts events by day, locally', () => {
  const storage = memoryStorage();
  assert.equal(u.count('page_view:shop', { storage, nav, now }), true);
  assert.equal(u.count('Page_View:shop', { storage, nav, now }), true);
  assert.deepEqual(u.summary({ storage }), [{ event: 'page_view:shop', day: '2026-12-01', n: 2 }]);
});

test('rejects free text in event names', () => {
  const storage = memoryStorage();
  for (const bad of ['', 'has space', 'a@b.com', '<x>', 'x'.repeat(80), null, 42]) {
    assert.equal(u.count(bad, { storage, nav, now }), false);
  }
  assert.deepEqual(u.summary({ storage }), []);
});

test('respects DNT and GPC', () => {
  const storage = memoryStorage();
  assert.equal(u.count('a', { storage, nav: { doNotTrack: '1' }, now }), false);
  assert.equal(u.count('a', { storage, nav: { globalPrivacyControl: true }, now }), false);
  assert.equal(u.browserOptedOut({ doNotTrack: '1' }), true);
  assert.equal(u.browserOptedOut({}), false);
});

test('opt-out stops counting and deletes counts; opt-in resumes', () => {
  const storage = memoryStorage();
  u.count('a', { storage, nav, now });
  assert.equal(u.setEnabled(false, { storage }), true);
  assert.equal(u.isEnabled({ storage, nav }), false);
  assert.equal(storage.getItem(u.STORAGE_KEY), null);
  assert.equal(u.count('a', { storage, nav, now }), false);
  u.setEnabled(true, { storage });
  assert.equal(u.count('a', { storage, nav, now }), true);
});

test('no storage or throwing storage never throws', () => {
  assert.equal(u.count('a', { storage: null, nav, now }), false);
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  assert.equal(u.count('a', { storage: bad, nav, now }), false);
  assert.equal(u.setEnabled(false, { storage: bad }), false);
});

test('prunes counts older than KEEP_DAYS and junk', () => {
  const storage = memoryStorage({ [u.STORAGE_KEY]: JSON.stringify({ 'old@2025-01-01': 3, 'junk': 1, 'neg@2026-11-30': -1 }) });
  u.count('a', { storage, nav, now });
  assert.deepEqual(u.summary({ storage }).map((r) => r.event), ['a']);
});
