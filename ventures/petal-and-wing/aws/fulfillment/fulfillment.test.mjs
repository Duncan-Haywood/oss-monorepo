import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sign, verify } from './lib/sign.mjs';
import { planOrder } from './lib/plan.mjs';
import { chooseQuote } from './lib/route.mjs';
import { tick, orderStatus } from './lib/machine.mjs';
import { receiveEvent } from './handler.mjs';

const KEY = 'k'.repeat(40);
const T0 = Date.parse('2026-12-01T00:00:00Z');
const H = 3600e3;
const event = {
  schema: 1, event: 'order.paid', eventId: 'ev1', orderNumber: 'PW-20261201-0001', currency: 'USD',
  amountPaid: 200, cardFees: 6.1, ship: { country: 'US' },
  lines: [
    { lineId: 'L1', kind: 'jewelry', id: 's00-ring-statement', qty: 1, metal: 'vermeil_14k', stones: true,
      breakdown: { metal_cost: 7, casting: 24, finishing: 8, setting: 9.5, stones_cost: 0.6, plating: 20, findings: 0, packaging: 2.5, shipping: 21, subtotal: 92.6 } },
    { lineId: 'L2', kind: 'apparel', category: 'dress', id: 'dress-1', qty: 1, breakdown: { subtotal: 60, shipping: 8 } },
  ],
};

test('signature: valid, tampered, stale, short key', () => {
  const body = JSON.stringify(event);
  const h = sign(body, KEY, T0 / 1000);
  assert.equal(verify(body, h, KEY, T0 / 1000 + 10).ok, true);
  assert.equal(verify(body + ' ', h, KEY, T0 / 1000).ok, false);
  assert.equal(verify(body, h, KEY, T0 / 1000 + 1000).ok, false);
  assert.equal(verify(body, h, 'short', T0 / 1000).ok, false);
  assert.throws(() => sign(body, 'short', T0 / 1000));
});

test('plan: two chains, plating step only for vermeil, budgets sum to costs', () => {
  const p = planOrder(event);
  assert.deepEqual(p.jobs.map((j) => `${j.chain}:${j.step}`),
    ['jewelry:cast', 'jewelry:set', 'jewelry:plate', 'jewelry:finish', 'jewelry:ship', 'dress:make', 'dress:ship']);
  assert.equal(p.costBudget, 92.6 + 60);
});

test('router: never commits a quote that breaks the margin guard', () => {
  // cost budget 152.6 + fees 6.1 => paid 160.7 leaves 2.0 of slack (an at-cost order)
  const p = planOrder({ ...event, amountPaid: 160.7 });
  const cast = p.jobs[0];                                      // budget 31, tolerance cap 35.65
  const quotes = [{ jobId: cast.id, step: 'cast', vendor: 'a', total: 32.5 }, { jobId: cast.id, step: 'cast', vendor: 'b', total: 30 }];
  assert.equal(chooseQuote(p, cast, quotes, T0).vendor, 'b');
  const tooDear = [{ jobId: cast.id, step: 'cast', vendor: 'c', total: 34 }];   // within tolerance, but the order would lose money
  assert.equal(chooseQuote(p, cast, tooDear, T0), null);
});

test('machine: rfq -> chase -> fallback vendor -> order -> done; escalates when vendors run out', () => {
  const p = planOrder(event);
  const vendorsFor = (chain, step) => (step === 'cast' ? ['v1', 'v2', 'v3', 'v4', 'v5'] : ['x']);
  let r = tick(p, T0, {}, vendorsFor);
  assert.ok(r.actions.some((a) => a.type === 'send_rfq' && a.vendor === 'v1'));
  const cast = p.jobs[0];
  for (const h of [24, 72, 144, 216]) { r = tick(p, T0 + h * H, {}, vendorsFor); }
  assert.equal(cast.state, 'rfq');                   // v1-v4 silent through 3 chases: fell back to v5
  assert.deepEqual(cast.candidates, ['v5']);
  for (const h of [240, 288, 360, 432]) { r = tick(p, T0 + h * H, {}, vendorsFor); }
  assert.equal(cast.state, 'escalated');            // no vendors left: the owner is told, nothing is committed
  assert.ok(r.actions.some((a) => a.type === 'escalate'));
  // a fresh order where a vendor quotes, acks and delivers
  const p2 = planOrder({ ...event, eventId: 'ev2', orderNumber: 'PW-2' });
  tick(p2, T0, {}, vendorsFor);
  const c2 = p2.jobs[0];
  r = tick(p2, T0 + H, { quotes: [{ jobId: c2.id, step: 'cast', vendor: 'v2', total: 25 }] }, vendorsFor);
  assert.equal(c2.state, 'ordered'); assert.equal(c2.vendor, 'v2');
  tick(p2, T0 + 2 * H, { acks: [{ jobId: c2.id, vendor: 'v2' }] }, vendorsFor);
  tick(p2, T0 + 3 * H, { done: [{ jobId: c2.id, vendor: 'v2' }] }, vendorsFor);
  assert.equal(c2.state, 'done');
  assert.equal(p2.jobs[1].state, 'rfq');            // next step (set) started
  assert.equal(orderStatus(p2), 'in_progress');
});

test('handler: rejects unsigned, accepts signed once, idempotent', async () => {
  const plans = new Map();
  const deps = { key: KEY, now: () => T0, store: { putPlanIfAbsent: async (k, v) => (plans.has(k) ? false : (plans.set(k, v), true)) } };
  const body = JSON.stringify(event);
  assert.equal((await receiveEvent({ body, headers: {} }, deps)).status, 401);
  const headers = { 'x-pw-signature': sign(body, KEY, T0 / 1000) };
  assert.equal((await receiveEvent({ body, headers }, deps)).status, 202);
  assert.equal((await receiveEvent({ body, headers }, deps)).status, 200);
});

test('plan: full outfit splits into one chain per maker', () => {
  const lines = [...event.lines,
    { lineId: 'L3', kind: 'apparel', category: 'shoes', id: 'shoe-1', qty: 1, breakdown: { subtotal: 50, shipping: 8 } },
    { lineId: 'L4', kind: 'apparel', category: 'hat', id: 'hat-1', qty: 1, breakdown: { subtotal: 20, shipping: 5 } },
    { lineId: 'L5', kind: 'apparel', category: 'socks', id: 'sock-1', qty: 1, breakdown: { subtotal: 8, shipping: 2 } }];
  const p = planOrder({ ...event, lines });
  const chains = [...new Set(p.jobs.map((j) => j.chain))];
  assert.deepEqual(chains, ['jewelry', 'dress', 'shoes', 'knitwear']);
  assert.deepEqual(p.jobs.find((j) => j.chain === 'knitwear').lines, ['L4', 'L5']);
});
