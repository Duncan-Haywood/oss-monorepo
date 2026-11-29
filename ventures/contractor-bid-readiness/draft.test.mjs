import test from 'node:test';
import assert from 'node:assert/strict';
import { DRAFT_KEY, clearDraft, isBlankDraft, loadDraft, normalizeDraft, sameDraft, saveDraft } from './draft.mjs';
import { MAX_ROWS, MAX_ROW_TEXT } from './share.mjs';

const memory = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
};
const checklist = {
  opportunity: 'County school roof RFP', due: '2099-03-10', dueTime: '14:00', timeZone: 'America/Chicago',
  items: [
    { name: 'Bid bond', owner: 'Lee', status: 'blocked', note: 'Surety by Friday' },
    { name: 'Insurance certificate ', owner: '', status: 'ready', note: '' },
  ],
};

test('a saved checklist comes back whole after a refresh (quality audit 2026-11-19, defect 4)', () => {
  const store = memory();
  assert.equal(saveDraft(store, checklist), true);
  const back = loadDraft(store);
  assert.deepEqual(back, checklist, 'every header field and row, as typed');
  assert.ok(sameDraft(back, checklist));
});

test('nothing saved, a blank draft or a cleared draft loads as null, so the example rows show', () => {
  const store = memory();
  assert.equal(loadDraft(store), null);
  saveDraft(store, { items: [{ name: ' ', owner: '', status: 'attention', note: '' }] });
  assert.equal(loadDraft(store), null, 'a draft with nothing typed is not restored');
  saveDraft(store, checklist);
  assert.equal(clearDraft(store), true);
  assert.equal(store.map.has(DRAFT_KEY), false);
  assert.equal(loadDraft(store), null);
});

test('a blocked, full or corrupted store never throws', () => {
  const blocked = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceededError'); }, removeItem() { throw new Error('x'); } };
  assert.equal(saveDraft(blocked, checklist), false, 'the page says the checklist is not saved');
  assert.equal(loadDraft(blocked), null);
  assert.equal(clearDraft(blocked), false);
  assert.equal(saveDraft(null, checklist), false);
  const store = memory();
  store.setItem(DRAFT_KEY, '{not json');
  assert.equal(loadDraft(store), null);
  store.setItem(DRAFT_KEY, JSON.stringify({ v: 99, ...checklist }));
  assert.equal(loadDraft(store), null, 'an unknown version is ignored, not misread');
});

test('a tampered draft is bounded: unknown status, bad date and zone, long text, too many rows', () => {
  const draft = normalizeDraft({
    opportunity: 7, due: '10/03/2099', dueTime: '2pm', timeZone: '<script>',
    items: [{ name: 'x'.repeat(500), owner: null, status: 'done', note: 'n' }, null, 'row',
      ...Array.from({ length: MAX_ROWS + 5 }, (_, i) => ({ name: `r${i}`, status: 'ready' }))],
  });
  assert.equal(draft.opportunity, '');
  assert.equal(draft.due, '');
  assert.equal(draft.dueTime, '');
  assert.equal(draft.timeZone, '');
  assert.equal(draft.items.length, MAX_ROWS);
  assert.equal(draft.items[0].name.length, MAX_ROW_TEXT);
  assert.equal(draft.items[0].status, 'attention');
  assert.equal(draft.items[0].owner, '');
  assert.equal(normalizeDraft(null), null);
  assert.equal(normalizeDraft([]), null);
});

test('isBlankDraft counts header fields and any row text as typed', () => {
  assert.equal(isBlankDraft(normalizeDraft({ items: [] })), true);
  assert.equal(isBlankDraft(normalizeDraft({ due: '2099-01-01', items: [] })), false);
  assert.equal(isBlankDraft(normalizeDraft({ items: [{ name: '', owner: 'Pat', status: 'attention', note: '' }] })), false);
  assert.equal(isBlankDraft(null), true);
});
