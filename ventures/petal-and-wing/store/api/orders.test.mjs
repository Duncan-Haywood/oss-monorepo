// node --test store/api/orders.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  makeHandlers, parseBody, hasAuthorizer, makeIsStaff, isStaffFromEnv, sourceIp, corsHeaders, validateCreateBody, hashToken, LIMITS, loadDefaults,
} from './orders.mjs';
import { MemoryStore, DynamoDbStore, ConflictError, NotFoundError } from './store.mjs';
import { loadCatalog } from '../lib/catalog.mjs';
import { validateOrder } from '../lib/order.mjs';

const catalog = loadCatalog(JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8')));
const config = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
const PIECE = catalog.apparel[0].id;
const ORIGIN = 'https://shop.example';

function setup(extra = {}) {
  const store = new MemoryStore();
  let t = Date.parse('2026-12-01T10:00:00Z');
  let n = 0;
  const h = makeHandlers({
    store, config, catalog, allowedOrigins: [ORIGIN],
    now: () => new Date((t += 60_000)),
    token: () => `tok${++n}abcdefghijklmnop`,
    ...extra,
  });
  return { store, h };
}

const post = (body, headers = {}) => ({
  requestContext: { http: { method: 'POST' } },
  headers: { 'content-type': 'application/json', origin: ORIGIN, ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});
const get = (number, headers = {}, staff = false) => ({
  requestContext: { http: { method: 'GET' }, ...(staff ? { authorizer: { jwt: { claims: { sub: 'staff-1', 'cognito:groups': ['staff'] } } } } : {}) },
  headers, pathParameters: { number },
});
const patch = (number, body, staff = true) => ({
  requestContext: { http: { method: 'PATCH' }, ...(staff ? { authorizer: { jwt: { claims: { sub: 'staff-1', 'cognito:groups': ['staff'] } } } } : {}) },
  headers: { 'content-type': 'application/json' }, pathParameters: { number }, body: JSON.stringify(body),
});
const good = () => ({
  lines: [{ kind: 'apparel', id: PIECE, qty: 2, colour: 'Black' }],
  client: { name: 'Test Client', email: 'client@example.com' },
  profile: { unit: 'cm', measurements: { bust: 88, waist: 70 } },
});
const json = (res) => JSON.parse(res.body);

test('createOrder makes a numbered order with a server-side estimate and a one-time token', async () => {
  const { h, store } = setup();
  const res = await h.createOrder(post(good()));
  assert.equal(res.statusCode, 201);
  const b = json(res);
  assert.equal(b.number, 'PW-20261201-0001');
  assert.equal(res.headers.location, '/orders/PW-20261201-0001');
  assert.equal(res.headers['access-control-allow-origin'], ORIGIN);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.deepEqual(validateOrder(b.order), []);
  assert.equal(b.order.estimate, true);
  assert.equal(b.order.markup, config.markup);
  assert.ok(b.order.totals && b.order.totals.price[0] > 0, 'totals re-estimated from the catalogue');
  assert.match(b.estimateNote, /estimate/);
  const rec = await store.getOrder(b.number);
  assert.equal(rec.tokenHash, hashToken(b.token));
  assert.ok(!JSON.stringify(rec).includes(b.token), 'token stored only as a hash');
  const second = json(await h.createOrder(post(good())));
  assert.equal(second.number, 'PW-20261201-0002');
});

test('createOrder ignores markup, deposit and totals sent by the browser', async () => {
  const { h } = setup();
  const body = { ...good(), markup: 0.01, depositPct: 0, totals: { price: [1, 1] }, config: { markup: 0 } };
  const b = json(await h.createOrder(post(body)));
  assert.equal(b.order.markup, config.markup);
  assert.equal(b.order.depositPct, config.depositPct);
  assert.notDeepEqual(b.order.totals.price, [1, 1]);
});

test('jewelry lines are accepted but left unpriced server-side', async () => {
  const { h } = setup();
  const body = { ...good(), lines: [{ kind: 'jewelry', id: 'ring-1', qty: 1, estimate: [1, 2] }] };
  const res = await h.createOrder(post(body));
  assert.equal(res.statusCode, 201);
  const b = json(res);
  assert.equal(b.order.totals.unpriced.length, 1);
  assert.deepEqual(b.order.totals.price, [0, 0]);
});

test('createOrder validation and limits', async () => {
  const { h } = setup();
  const cases = [
    [{ ...good(), lines: [] }, 400, /lines/],
    [{ ...good(), lines: [{ id: 'NOPE-999' }] }, 400, /not in the catalogue/],
    [{ ...good(), lines: [{ id: '<script>' }] }, 400, /catalogue id/],
    [{ ...good(), lines: [{ id: PIECE, qty: 1000 }] }, 400, /qty/],
    [{ ...good(), lines: [{ id: PIECE, route: 'cheap' }] }, 400, /route/],
    [{ ...good(), lines: Array.from({ length: LIMITS.lines + 1 }, () => ({ id: PIECE })) }, 400, /at most/],
    [{ ...good(), client: { name: 'A' } }, 400, /email or phone/],
    [{ ...good(), client: { name: '', email: 'a@b.co' } }, 400, /name is required/],
    [{ ...good(), client: { name: 'A', email: 'nope' } }, 400, /email looks wrong/],
    [{ ...good(), client: { name: 'A', email: 'a@b.co', notes: 'x'.repeat(LIMITS.notesLength + 1) } }, 400, /notes/],
    [{ ...good(), profile: { measurements: { bust: -3 } } }, 400, /measurement/],
    [{ ...good(), lines: [{ id: PIECE, options: JSON.parse('{"__proto__": "x"}') }] }, 400, /option/],
  ];
  for (const [body, status, re] of cases) {
    const res = await h.createOrder(post(body));
    assert.equal(res.statusCode, status, JSON.stringify(body).slice(0, 120));
    assert.match(JSON.stringify(json(res)), re);
  }
  assert.equal((await h.createOrder(post('{not json'))).statusCode, 400);
  assert.equal((await h.createOrder(post('[1]'))).statusCode, 400);
  assert.equal((await h.createOrder(post(JSON.stringify({ pad: 'x'.repeat(LIMITS.bodyBytes) })))).statusCode, 413);
  assert.equal((await h.createOrder(post(good(), { 'content-type': 'text/plain' }))).statusCode, 415);
  assert.equal((await h.createOrder({ headers: {} })).statusCode, 400);
});

test('base64 bodies are decoded and size-checked', async () => {
  const { h } = setup();
  const ev = post(good());
  ev.body = Buffer.from(ev.body).toString('base64');
  ev.isBase64Encoded = true;
  assert.equal((await h.createOrder(ev)).statusCode, 201);
  assert.throws(() => parseBody({ body: Buffer.from('x'.repeat(LIMITS.bodyBytes + 10)).toString('base64'), isBase64Encoded: true }),
    (e) => e.statusCode === 413);
});

test('Idempotency-Key replays the first order instead of making a second', async () => {
  const { h, store } = setup();
  const a = json(await h.createOrder(post(good(), { 'idempotency-key': 'k-1' })));
  const res = await h.createOrder(post(good(), { 'Idempotency-Key': 'k-1' }));
  assert.equal(res.statusCode, 200);
  assert.deepEqual({ number: json(res).number, replayed: json(res).replayed }, { number: a.number, replayed: true });
  assert.equal(json(res).token, undefined, 'a replay never re-issues the token');
  assert.equal(store.orders.size, 1);
});

test('getOrder needs the right token unless staff, and hides which part was wrong', async () => {
  const { h } = setup();
  const b = json(await h.createOrder(post(good())));
  const ok = await h.getOrder(get(b.number, { 'X-Order-Token': b.token }));
  assert.equal(ok.statusCode, 200);
  assert.equal(json(ok).order.number, b.number);
  assert.equal(json(ok).timeline[0].status, 'quote_requested');
  assert.equal(json(ok).tokenHash, undefined);
  const wrong = await h.getOrder(get(b.number, { 'x-order-token': 'tok999abcdefghijklmnop' }));
  const missing = await h.getOrder(get('PW-20261201-0099', { 'x-order-token': b.token }));
  assert.equal(wrong.statusCode, 404);
  assert.equal(missing.statusCode, 404);
  assert.equal(wrong.body, missing.body);
  assert.equal((await h.getOrder(get(b.number))).statusCode, 404);
  assert.equal((await h.getOrder(get('not-a-number'))).statusCode, 400);
  const staff = await h.getOrder(get(b.number, {}, true));
  assert.equal(staff.statusCode, 200);
  assert.equal(json(staff).version, 1);
  assert.deepEqual(json(staff).nextStatuses, ['deposit_paid']);
});

test('updateStatus: staff only, follows the lifecycle, records history', async () => {
  const { h } = setup();
  const { number } = json(await h.createOrder(post(good())));
  assert.equal((await h.updateStatus(patch(number, { status: 'deposit_paid' }, false))).statusCode, 403);
  const r1 = await h.updateStatus(patch(number, { status: 'deposit_paid', note: 'Deposit received' }));
  assert.equal(r1.statusCode, 200);
  const b1 = json(r1);
  assert.equal(b1.order.status, 'deposit_paid');
  assert.equal(b1.order.history.at(-1).note, 'Deposit received');
  assert.equal(b1.version, 2);
  // Apparel orders cannot skip pattern and toile.
  const skip = await h.updateStatus(patch(number, { status: 'production' }));
  assert.equal(skip.statusCode, 409);
  assert.equal((await h.updateStatus(patch(number, { status: 'teleported' }))).statusCode, 400);
  assert.equal((await h.updateStatus(patch(number, { status: 'pattern_toile', note: 'x'.repeat(501) }))).statusCode, 400);
  // Stale expectedVersion.
  const stale = await h.updateStatus(patch(number, { status: 'pattern_toile', expectedVersion: 1 }));
  assert.equal(stale.statusCode, 409);
  const fresh = await h.updateStatus(patch(number, { status: 'pattern_toile', expectedVersion: 2 }));
  assert.equal(fresh.statusCode, 200);
  assert.equal((await h.updateStatus(patch('PW-20261201-0099', { status: 'deposit_paid' }))).statusCode, 404);
});

test('updateStatus retries a lost race when no expectedVersion is given', async () => {
  const store = new MemoryStore();
  const real = store.updateOrder.bind(store);
  let fails = 1;
  store.updateOrder = async (...a) => { if (fails-- > 0) throw new ConflictError(); return real(...a); };
  const { h } = setup({ store });
  const { number } = json(await h.createOrder(post(good())));
  const res = await h.updateStatus(patch(number, { status: 'deposit_paid' }));
  assert.equal(res.statusCode, 200);
});

test('OPTIONS preflight, CORS allow-list, missing store and hidden errors', async () => {
  const { h } = setup();
  const pre = await h.createOrder({ requestContext: { http: { method: 'OPTIONS' } }, headers: { Origin: ORIGIN } });
  assert.equal(pre.statusCode, 204);
  assert.equal(pre.headers['access-control-allow-origin'], ORIGIN);
  assert.deepEqual(corsHeaders({ headers: { origin: 'https://evil.example' } }, [ORIGIN]), {});
  const none = makeHandlers({});
  assert.equal((await none.createOrder(post(good()))).statusCode, 503);
  const store = new MemoryStore();
  store.nextCounter = async () => { throw new Error('secret internal detail'); };
  const logs = [];
  const broken = makeHandlers({ store, catalog, log: (...a) => logs.push(a) });
  const res = await broken.createOrder(post(good()));
  assert.equal(res.statusCode, 500);
  assert.ok(!res.body.includes('secret'));
  assert.ok(!JSON.stringify(logs).includes('secret'));
});

test('daily counter past 9999 answers 503', async () => {
  const store = new MemoryStore();
  store.counters.set('20261201', 9999);
  const { h } = setup({ store });
  assert.equal((await h.createOrder(post(good()))).statusCode, 503);
});

test('hasAuthorizer and validateCreateBody keep only known fields', () => {
  assert.equal(hasAuthorizer({}), false);
  assert.equal(hasAuthorizer({ requestContext: { authorizer: {} } }), false);
  assert.equal(hasAuthorizer({ requestContext: { authorizer: { jwt: {} } } }), false);
  assert.equal(hasAuthorizer({ requestContext: { authorizer: { iam: { userArn: 'x' } } } }), true);
  const { problems, input } = validateCreateBody({ ...good(), evil: 1, client: { ...good().client, role: 'admin' } }, { catalog });
  assert.deepEqual(problems, []);
  assert.equal(input.evil, undefined);
  assert.equal(input.client.role, undefined);
});

test('loadDefaults reads config and catalogue from the tree', async () => {
  const d = await loadDefaults();
  assert.equal(d.config.depositPct, config.depositPct);
  assert.ok(d.catalog.get(PIECE));
});

// ---------- DynamoDbStore against a fake document client ----------

function fakeDoc() {
  const items = new Map();
  const fail = (name) => { const e = new Error(name); e.name = name; return e; };
  const cond = (expr, cur, vals = {}) => {
    if (!expr) return true;
    if (expr === 'attribute_not_exists(pk)') return !cur;
    if (expr.startsWith('attribute_exists(pk) AND')) return !!cur && cur.version === vals[':expected'];
    throw new Error(`fake: unknown condition ${expr}`);
  };
  return {
    items,
    async get({ Key }) { const it = items.get(Key.pk); return it ? { Item: structuredClone(it) } : {}; },
    async put({ Item, ConditionExpression, ExpressionAttributeValues }) {
      if (!cond(ConditionExpression, items.get(Item.pk), ExpressionAttributeValues)) throw fail('ConditionalCheckFailedException');
      items.set(Item.pk, structuredClone(Item));
      return {};
    },
    async update({ Key, ExpressionAttributeValues }) {
      const cur = items.get(Key.pk) || { pk: Key.pk, n: 0, ttl: ExpressionAttributeValues[':ttl'] };
      cur.n += ExpressionAttributeValues[':one'];
      items.set(Key.pk, cur);
      return { Attributes: { n: cur.n } };
    },
    async transactWrite({ TransactItems }) {
      for (const { Put } of TransactItems) {
        if (!cond(Put.ConditionExpression, items.get(Put.Item.pk))) throw fail('TransactionCanceledException');
      }
      for (const { Put } of TransactItems) items.set(Put.Item.pk, structuredClone(Put.Item));
      return {};
    },
  };
}

test('DynamoDbStore runs the full handler flow against a document client', async () => {
  const doc = fakeDoc();
  const store = new DynamoDbStore({ tableName: 'pw-orders', doc, now: () => Date.parse('2026-12-01T10:00:00Z') });
  const { h } = setup({ store });
  const a = json(await h.createOrder(post(good(), { 'idempotency-key': 'abc' })));
  assert.equal(a.number, 'PW-20261201-0001');
  assert.ok(doc.items.has('ORDER#PW-20261201-0001'));
  assert.equal(doc.items.get('COUNTER#20261201').n, 1);
  assert.equal(doc.items.get('ORDER#PW-20261201-0001').gsi1pk, 'STATUS#quote_requested');
  const replay = json(await h.createOrder(post(good(), { 'idempotency-key': 'abc' })));
  assert.equal(replay.number, a.number);
  const up = json(await h.updateStatus(patch(a.number, { status: 'deposit_paid' })));
  assert.equal(up.version, 2);
  assert.equal(doc.items.get(`ORDER#${a.number}`).status, 'deposit_paid');
  await assert.rejects(store.updateOrder(a.number, { order: up.order }, 1), ConflictError);
  await assert.rejects(store.updateOrder('PW-20261201-0042', { order: { ...up.order, number: 'PW-20261201-0042' } }, 1), NotFoundError);
  await assert.rejects(store.createOrder({ order: up.order }), ConflictError);
  assert.throws(() => new DynamoDbStore({ tableName: 't' }));
});

test('MemoryStore contract', async () => {
  const s = new MemoryStore();
  assert.equal(await s.nextCounter('20261201'), 1);
  assert.equal(await s.nextCounter('20261201'), 2);
  assert.equal(await s.nextCounter('20261202'), 1);
  await assert.rejects(s.nextCounter('2026-12-01'));
  const order = { number: 'PW-20261201-0001', status: 'quote_requested' };
  const rec = await s.createOrder({ order, tokenHash: 'h' }, { idempotencyKey: 'i' });
  assert.equal(rec.version, 1);
  rec.order.status = 'mutated';
  assert.equal((await s.getOrder(order.number)).order.status, 'quote_requested', 'returns copies');
  await assert.rejects(s.createOrder({ order }), ConflictError);
  await assert.rejects(s.createOrder({ order: { number: 'PW-20261201-0002' } }, { idempotencyKey: 'i' }), ConflictError);
  assert.equal(await s.findByIdempotencyKey('i'), order.number);
  assert.equal(await s.getOrder('PW-20261201-0009'), null);
});

test('staff means a staff group, scope or listed IAM principal, not any authorizer', async () => {
  const isStaff = makeIsStaff({ iamArns: ['arn:aws:iam::000000000000:user/ops'] });
  const ev = (authorizer) => ({ requestContext: { authorizer } });
  assert.equal(isStaff(ev({ jwt: { claims: { sub: 'customer-1' } } })), false);
  assert.equal(isStaff(ev({ jwt: { claims: { 'cognito:groups': ['customers'] } } })), false);
  assert.equal(isStaff(ev({ jwt: { claims: { 'cognito:groups': ['staff'] } } })), true);
  assert.equal(isStaff(ev({ jwt: { claims: { 'cognito:groups': '[customers staff]' } } })), true);
  assert.equal(isStaff(ev({ jwt: { claims: {}, scopes: ['pw/staff'] } })), true);
  assert.equal(isStaff(ev({ jwt: { claims: { scope: 'openid pw/staff' } } })), true);
  assert.equal(isStaff(ev({ iam: { userArn: 'arn:aws:iam::000000000000:user/other' } })), false);
  assert.equal(isStaff(ev({ iam: { userArn: 'arn:aws:iam::000000000000:user/ops' } })), true);
  assert.equal(isStaff(ev({ lambda: { staff: 'yes' } })), false);
  assert.equal(isStaff(ev({ lambda: { staff: true } })), true);
  assert.equal(isStaff({}), false);
  assert.equal(isStaffFromEnv({ PW_STAFF_GROUP: 'ops' })(ev({ jwt: { claims: { 'cognito:groups': ['ops'] } } })), true);

  const { h } = setup();
  const a = json(await h.createOrder(post(good())));
  const customer = { sub: 'customer-1' };
  const pat = await h.updateStatus({ ...patch(a.number, { status: 'deposit_paid' }), requestContext: { http: { method: 'PATCH' }, authorizer: { jwt: { claims: customer } } } });
  assert.equal(pat.statusCode, 403);
  const g = await h.getOrder({ ...get(a.number), requestContext: { http: { method: 'GET' }, authorizer: { jwt: { claims: customer } } } });
  assert.equal(g.statusCode, 404, 'a signed-in non-staff caller still needs the order token');
});

test('POST /orders is capped per source IP per day, before a number is spent', async () => {
  const { h, store } = setup({ dailyOrdersPerCaller: 2 });
  const from = (ip) => ({ ...post(good()), requestContext: { http: { method: 'POST', sourceIp: ip } } });
  assert.equal((await h.createOrder(from('198.51.100.7'))).statusCode, 201);
  assert.equal((await h.createOrder(from('198.51.100.7'))).statusCode, 201);
  const third = await h.createOrder(from('198.51.100.7'));
  assert.equal(third.statusCode, 429);
  assert.equal(await store.nextCounter('20261201'), 3, 'the refused request did not use a number');
  assert.equal((await h.createOrder(from('203.0.113.9'))).statusCode, 201);
  assert.equal(sourceIp({ requestContext: { identity: { sourceIp: '192.0.2.1' } } }), '192.0.2.1');
  assert.equal(sourceIp({}), '');
  await assert.rejects(store.countRequest('not-hex', '20261201'));
});

test('an Idempotency-Key reused with a different body is a new order, not a replay', async () => {
  const { h } = setup();
  const a = json(await h.createOrder(post(good(), { 'idempotency-key': 'shared' })));
  const other = { ...good(), client: { name: 'Someone Else', email: 'else@example.com' } };
  const res = await h.createOrder(post(other, { 'idempotency-key': 'shared' }));
  assert.equal(res.statusCode, 201);
  const b = json(res);
  assert.notEqual(b.number, a.number);
  assert.equal(b.replayed, undefined);
});

test('DynamoDbStore.countRequest counts per bucket and day', async () => {
  const doc = fakeDoc();
  const store = new DynamoDbStore({ tableName: 'pw-orders', doc, now: () => Date.parse('2026-12-01T10:00:00Z') });
  const b = hashToken('rate:198.51.100.7');
  assert.equal(await store.countRequest(b, '20261201'), 1);
  assert.equal(await store.countRequest(b, '20261201'), 2);
  assert.equal(await store.countRequest(b, '20261202'), 1);
  assert.ok(doc.items.has(`RATE#20261201#${b}`));
});
