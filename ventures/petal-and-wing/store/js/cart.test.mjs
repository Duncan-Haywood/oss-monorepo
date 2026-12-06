// Tests for the cart page's pure helpers. Run: node --test store/js/cart.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '../lib/catalog.mjs';
import { addLine, memoryStorage, cartTotals } from '../lib/cart.mjs';
import { createProfile, setMeasurement } from '../lib/measurements.mjs';
import { validateOrder, parseOrderNumber } from '../lib/order.mjs';
import {
  loadClient, saveClient, clientErrors, pickOrderNumber, checkoutHref, optionSummary,
  lineView, measureStatus, buildQuote, nextSteps, lineHTML, summaryHTML, measureHTML, editHTML, CLIENT_KEY,
} from './cart.js';

const catPath = fileURLToPath(new URL('../data/catalog.json', import.meta.url));
const raw = existsSync(catPath) ? JSON.parse(readFileSync(catPath, 'utf8')) : null;
const cat = raw ? loadCatalog(raw) : null;
const skip = raw ? false : 'store/data/catalog.json missing (run node store/build.mjs)';

test('client details round-trip and survive bad storage', () => {
  const s = memoryStorage();
  assert.equal(saveClient(s, { name: ' Ada ', email: 'ada@example.com', number: 'nope' }), true);
  const c = loadClient(s);
  assert.equal(c.name, 'Ada');
  assert.equal(c.number, '');
  s.setItem(CLIENT_KEY, '{bad json');
  assert.equal(loadClient(s).name, '');
  const throwing = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(loadClient(throwing).email, '');
  assert.equal(saveClient(throwing, {}), false);
  assert.equal(saveClient(null, {}), false);
});

test('clientErrors needs name, a sane email and the terms', () => {
  assert.deepEqual(clientErrors({ name: 'Ada', email: 'ada@example.com' }), {});
  const e = clientErrors({ name: ' ', email: 'ada@' }, { termsAccepted: false });
  assert.ok(e.name && e.email && e.terms);
  assert.ok(clientErrors({ name: 'A', email: '' }).email);
});

test('pickOrderNumber keeps today\'s number and makes a new one otherwise', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  assert.equal(pickOrderNumber('PW-20261201-0042', now), 'PW-20261201-0042');
  const n = pickOrderNumber('PW-20261130-0042', now, () => 0.5);
  assert.match(n, /^PW-20261201-\d{4}$/);
  assert.ok(parseOrderNumber(pickOrderNumber('', now, () => 0)).counter >= 1);
  assert.ok(parseOrderNumber(pickOrderNumber('', now, () => 0.99999999)).counter <= 9999);
});

test('checkoutHref only allows https and keeps the order number out of the URL', () => {
  assert.equal(checkoutHref(null, 'PW-20261201-0001'), null);
  assert.equal(checkoutHref('javascript:alert(1)', 'x'), null);
  assert.equal(checkoutHref('http://pay.example.com/x', 'x'), null);
  assert.equal(checkoutHref('not a url', 'x'), null);
  const h = checkoutHref('https://pay.example.com/c?ref=a', 'PW-20261201-0001');
  const u = new URL(h);
  assert.equal(u.searchParams.get('order'), null);
  assert.equal(u.hash, '');
  assert.equal(u.searchParams.get('ref'), 'a');
});

test('optionSummary uses labels and falls back to ids', () => {
  const piece = { tailoringOptions: [{ id: 'length', label: 'Length', choices: [{ id: 'maxi', label: 'Floor length' }] }] };
  assert.equal(optionSummary(piece, { options: { length: 'maxi', odd: 'x' } }), 'Length: Floor length · odd: x');
  assert.equal(optionSummary(null, { options: {} }), '');
});

test('nextSteps mentions the number and the contact when set', () => {
  const s = nextSteps({ contactEmail: 'hello@example.com', number: 'PW-20261201-0001', measuresComplete: false });
  assert.ok(s.some((x) => x.includes('hello@example.com') && x.includes('PW-20261201-0001')));
  assert.ok(s.some((x) => /measurements/.test(x)));
  assert.ok(s.some((x) => /estimate/.test(x)));
  assert.ok(nextSteps({ number: 'N' }).every((x) => !x.includes('null')));
});

test('rendering escapes visitor and catalogue text', () => {
  const v = { key: 'k"<', kind: 'jewelry', id: '<b>', name: '<img src=x onerror=1>', known: false, qty: 2,
    colour: '"><script>', route: '', routeLabel: '', options: '<i>', unitPrice: null, price: null };
  const html = lineHTML(v, { kind: 'jewelry', id: '<b>', options: {} }, null, 0);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('Price on request'));
  assert.ok(!html.includes('Estimate</span>'));
});

test('summary shows deposit and the estimate note', () => {
  const t = { units: 2, unpriced: [{ key: 'x' }], price: [1000, 1200], deposit: [300, 360], balance: [700, 840], markup: 0.5 };
  const h = summaryHTML(t, 0.3);
  assert.match(h, /Deposit after you accept the quote \(30%\)/);
  assert.match(h, /\$300–\$360/);
  assert.match(h, /estimates until a maker quotes/);
  assert.match(h, /1 line is priced on request/);
});

test('jewelry-only cart needs no body measurements', () => {
  const st = measureStatus([{ kind: 'jewelry', id: 'ring', qty: 1 }], loadCatalog({}), createProfile());
  assert.equal(st.complete, true);
  assert.equal(st.apparel, false);
  assert.match(measureHTML(st), /no body measurements/);
});

test('apparel cart: lines, totals, completeness and the order file', { skip }, () => {
  const piece = cat.apparel[0];
  let lines = addLine([], { kind: 'apparel', id: piece.id, qty: 2, colour: piece.colourways[0] });
  lines = addLine(lines, { kind: 'jewelry', id: 'band-ring', estimate: [200, 260] });
  const totals = cartTotals(lines, { env: cat.env, pieces: cat, markup: 0.5, depositPct: 0.3 });
  assert.equal(totals.unpriced.length, 0);

  const v = lineView(lines[0], cat, totals);
  assert.equal(v.name, piece.name);
  assert.ok(v.price[0] > 0 && v.price[1] >= v.price[0]);
  const html = lineHTML(v, lines[0], piece, 0);
  assert.match(html, /Estimate/);
  assert.match(editHTML(lines[0], piece, 0), /data-field="colour"/);
  assert.match(editHTML(lines[0], piece, 0), /data-option="/);
  assert.equal(editHTML(lines[1], null, 1), '');

  let prof = createProfile();
  const empty = measureStatus(lines, cat, prof);
  assert.equal(empty.complete, false);
  assert.ok(empty.needed > 1);
  assert.match(measureHTML(empty), /measure\.html/);
  for (const it of empty.items) prof = setMeasurement(prof, it.id, (Number(it.min) + Number(it.max)) / 2, 'cm');
  const full = measureStatus(lines, cat, prof);
  assert.equal(full.complete, true);
  assert.equal(full.pct, 100);

  const number = 'PW-20261201-0123';
  const q = buildQuote({
    lines, cat, profile: prof, client: { name: 'Ada Example', email: 'ada@example.com' },
    config: { markup: 0.5, depositPct: 0.3 }, totals, date: new Date('2026-12-01T09:00:00Z'), number,
  });
  assert.deepEqual(validateOrder(q.order), []);
  assert.equal(q.order.number, number);
  assert.equal(q.filename, `petal-and-wing-${number}.json`);
  // wardrobe.py shape at the top level, apparel lines only
  assert.equal(q.file.client.name, `Ada Example ${number}`);
  assert.equal(q.file.lines.length, 1);
  assert.equal(q.file.lines[0].piece, piece.id);
  assert.equal(q.file.lines[0].qty, 2);
  assert.ok(Object.keys(q.file.client.measurements).length >= empty.needed);
  assert.equal(q.file.order.lines.length, 2);
  assert.equal(q.file.order.estimate, true);
});

test('jewelry-only quote downloads the order itself', () => {
  const lines = addLine([], { kind: 'jewelry', id: 'band-ring', estimate: [200, 260] });
  const q = buildQuote({
    lines, cat: loadCatalog({}), profile: createProfile(), client: { name: 'Ada', email: 'ada@example.com' },
    date: new Date('2026-12-01T09:00:00Z'), number: 'PW-20261201-0001',
  });
  assert.equal(q.file, q.order);
  assert.throws(() => buildQuote({ lines, cat: loadCatalog({}), profile: createProfile(), client: { name: 'A' }, number: 'bad' }));
  assert.throws(() => buildQuote({ lines: [], cat: loadCatalog({}), profile: createProfile(), client: { name: 'A' }, number: 'PW-20261201-0001' }));
});
