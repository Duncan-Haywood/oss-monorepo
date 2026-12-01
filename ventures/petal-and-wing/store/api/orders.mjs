// Order-intake API: AWS Lambda handlers (Node 20, no dependencies).
//
//   POST  /orders                       createOrder   public
//   GET   /orders/{number}              getOrder      public with the order's
//                                                     tracking token (X-Order-Token)
//                                                     or staff (authorizer)
//   PATCH /staff/orders/{number}/status updateStatus  staff only
//
// Event shape: API Gateway HTTP API payload v2 (REST API v1 also works: the
// fields read here exist in both). Staff routes rely on an authorizer that API
// Gateway runs upstream (JWT/Cognito or IAM); this code holds no secrets and
// only checks that an authorizer context is present, as defence in depth.
//
// Order logic (numbering, validation, the status lifecycle) comes from
// store/lib/order.mjs; prices are re-estimated server-side from the catalogue
// with store/lib/cart.mjs, never taken from the request. Every price stays an
// estimate (`estimate: true`) until a maker quotes in writing.
//
// Deploy wrapper: build handlers with makeHandlers({store: new DynamoDbStore(...)})
// or call configure(...) once at cold start and export the default handlers.
// See store/api/README.md.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  buildOrder, transition, nextStatuses, parseOrderNumber, timeline,
  OrderError, STATUSES, MAX_COUNTER, ESTIMATE_NOTE,
} from '../lib/order.mjs';
import { cartTotals, normalizeLine, MAX_QTY } from '../lib/cart.mjs';
import { ROUTES } from '../lib/pricing.mjs';
import { loadCatalog } from '../lib/catalog.mjs';
import { MemoryStore, ConflictError, NotFoundError } from './store.mjs';

// ---------- limits ----------

export const LIMITS = Object.freeze({
  bodyBytes: 64 * 1024,
  lines: 100, // a full wardrobe plan is ~100 pieces
  idLength: 40,
  optionsPerLine: 20,
  optionKeyLength: 60,
  optionValueLength: 120,
  colourLength: 60,
  measurements: 80,
  nameLength: 120,
  emailLength: 200,
  phoneLength: 40,
  notesLength: 2000,
  sizeLength: 8,
  statusNoteLength: 500,
  idempotencyKeyLength: 200,
  tokenLength: 100,
});

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_RE = /^[A-Za-z0-9_-]+$/;
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';

// ---------- HTTP helpers ----------

const BASE_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

function header(event, name) {
  const h = (event && event.headers) || {};
  const want = name.toLowerCase();
  for (const k of Object.keys(h)) if (k.toLowerCase() === want) return h[k];
  return undefined;
}

/** CORS headers for an allowed origin; {} when the origin is not on the list. */
export function corsHeaders(event, allowedOrigins = []) {
  const origin = header(event, 'origin');
  if (!origin || !allowedOrigins.includes(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
    'access-control-allow-headers': 'content-type,authorization,x-order-token,idempotency-key',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

function respond(statusCode, body, extra = {}) {
  return { statusCode, headers: { ...BASE_HEADERS, ...extra }, body: JSON.stringify(body) };
}

class HttpError extends Error {
  constructor(statusCode, error, problems = undefined) {
    super(error);
    this.statusCode = statusCode;
    this.problems = problems;
  }
}

/** Parse the JSON body, enforcing the byte limit before parsing. */
export function parseBody(event, maxBytes = LIMITS.bodyBytes) {
  let raw = event && event.body;
  if (raw == null || raw === '') throw new HttpError(400, 'a JSON body is required');
  if (!isStr(raw)) throw new HttpError(400, 'the body must be JSON text');
  if (event.isBase64Encoded) {
    if (raw.length > Math.ceil(maxBytes / 3) * 4 + 4) throw new HttpError(413, `the body is over ${maxBytes} bytes`);
    raw = Buffer.from(raw, 'base64').toString('utf8');
  }
  if (Buffer.byteLength(raw, 'utf8') > maxBytes) throw new HttpError(413, `the body is over ${maxBytes} bytes`);
  const ct = String(header(event, 'content-type') || '').toLowerCase();
  if (ct && !ct.startsWith('application/json')) throw new HttpError(415, 'content-type must be application/json');
  let data;
  try { data = JSON.parse(raw); } catch { throw new HttpError(400, 'the body is not valid JSON'); }
  if (!isObj(data)) throw new HttpError(400, 'the body must be a JSON object');
  return data;
}

/**
 * Staff check: an authorizer context alone is not enough, since a customer
 * sign-in or an authorizer that only checks issuer and audience would pass.
 * Staff means one of:
 *   - JWT: claims['cognito:groups'] includes `group`, or the token's scopes include `scope`;
 *   - IAM: the caller's userArn is in `iamArns`;
 *   - Lambda authorizer: context `{ staff: true }` (the authorizer decides).
 */
export function makeIsStaff({ group = 'staff', scope = 'pw/staff', iamArns = [] } = {}) {
  const arns = new Set((iamArns || []).filter(isStr));
  const list = (v) => (Array.isArray(v) ? v.map(String)
    : isStr(v) ? v.replace(/^\[|\]$/g, '').split(/[\s,]+/).filter(Boolean) : []);
  return (event) => {
    const a = event && event.requestContext && event.requestContext.authorizer;
    if (!isObj(a)) return false;
    const jwt = isObj(a.jwt) ? a.jwt : null;
    if (jwt) {
      const claims = isObj(jwt.claims) ? jwt.claims : {};
      if (list(claims['cognito:groups']).includes(group)) return true;
      if (list(jwt.scopes).includes(scope) || list(claims.scope).includes(scope)) return true;
    }
    const iam = isObj(a.iam) ? a.iam : null;
    if (iam && isStr(iam.userArn) && arns.has(iam.userArn)) return true;
    const lam = isObj(a.lambda) ? a.lambda : null;
    if (lam && lam.staff === true) return true;
    return false;
  };
}

/** makeIsStaff() from PW_STAFF_GROUP, PW_STAFF_SCOPE and PW_STAFF_IAM_ARNS (comma-separated). */
export function isStaffFromEnv(env = process.env) {
  return makeIsStaff({
    group: env.PW_STAFF_GROUP || 'staff',
    scope: env.PW_STAFF_SCOPE || 'pw/staff',
    iamArns: String(env.PW_STAFF_IAM_ARNS || '').split(',').map((x) => x.trim()).filter(Boolean),
  });
}

/** Per-caller cap on POST /orders per UTC day, checked before an order number is spent. */
export const DAILY_ORDERS_PER_CALLER = 20;

/** The caller's source IP from API Gateway (v2 or v1 payload), or ''. */
export function sourceIp(event) {
  const rc = (event && event.requestContext) || {};
  const ip = (rc.http && rc.http.sourceIp) || (rc.identity && rc.identity.sourceIp) || '';
  return isStr(ip) ? ip.slice(0, 64) : '';
}

/** True when API Gateway attached an authorizer context (JWT, Lambda or IAM). */
export function hasAuthorizer(event) {
  const a = event && event.requestContext && event.requestContext.authorizer;
  if (!isObj(a)) return false;
  return Object.keys(a).some((k) => a[k] != null && a[k] !== '' && !(isObj(a[k]) && !Object.keys(a[k]).length));
}

// ---------- tokens ----------

export const hashToken = (token) => createHash('sha256').update(String(token), 'utf8').digest('hex');
const defaultToken = () => randomBytes(24).toString('base64url');

function tokenMatches(token, tokenHash) {
  if (!isStr(token) || !token || token.length > LIMITS.tokenLength || !TOKEN_RE.test(token)) return false;
  if (!isStr(tokenHash) || tokenHash.length !== 64) return false;
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(tokenHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------- input validation ----------

function checkText(problems, label, v, max, { required = false } = {}) {
  if (v == null || v === '') {
    if (required) problems.push(`${label} is required`);
    return;
  }
  if (!isStr(v) && typeof v !== 'number') { problems.push(`${label} must be text`); return; }
  if (String(v).length > max) problems.push(`${label} is longer than ${max} characters`);
}

function checkLine(problems, raw, i, catalog) {
  const at = `line ${i + 1}`;
  if (!isObj(raw)) { problems.push(`${at} must be an object`); return; }
  const kind = raw.kind == null ? 'apparel' : raw.kind;
  if (kind !== 'apparel' && kind !== 'jewelry') problems.push(`${at}: kind must be apparel or jewelry`);
  if (!isStr(raw.id) || !raw.id || raw.id.length > LIMITS.idLength || !ID_RE.test(raw.id)) {
    problems.push(`${at}: id must be a catalogue id`);
  } else if (kind === 'apparel' && catalog && !catalog.get(raw.id)) {
    problems.push(`${at}: ${raw.id} is not in the catalogue`);
  }
  if (raw.qty != null) {
    const q = Number(raw.qty);
    if (!Number.isInteger(q) || q < 1 || q > MAX_QTY) problems.push(`${at}: qty must be a whole number 1..${MAX_QTY}`);
  }
  if (raw.route != null && raw.route !== '' && !ROUTES.includes(raw.route)) problems.push(`${at}: unknown route`);
  checkText(problems, `${at}: colour`, raw.colour ?? raw.color, LIMITS.colourLength);
  if (raw.options != null) {
    if (!isObj(raw.options)) problems.push(`${at}: options must be an object`);
    else {
      const keys = Object.keys(raw.options);
      if (keys.length > LIMITS.optionsPerLine) problems.push(`${at}: more than ${LIMITS.optionsPerLine} options`);
      for (const k of keys) {
        const v = raw.options[k];
        if (BAD_KEYS.has(k) || k.length > LIMITS.optionKeyLength) { problems.push(`${at}: bad option name`); break; }
        if (!(isStr(v) || typeof v === 'number' || typeof v === 'boolean' || v == null)
          || (isStr(v) && v.length > LIMITS.optionValueLength)) {
          problems.push(`${at}: option ${k} must be short text, a number or true/false`);
          break;
        }
      }
    }
  }
}

/**
 * Validate a createOrder body. Returns {problems, input} where input holds
 * only the fields buildOrder() reads; everything else in the body is ignored.
 */
export function validateCreateBody(body, { catalog = null } = {}) {
  const problems = [];
  const lines = body.lines;
  if (!Array.isArray(lines) || lines.length === 0) problems.push('lines must be a non-empty array');
  else if (lines.length > LIMITS.lines) problems.push(`at most ${LIMITS.lines} lines per order`);
  else lines.forEach((ln, i) => checkLine(problems, ln, i, catalog));

  const client = body.client;
  if (!isObj(client)) problems.push('client is required');
  else {
    checkText(problems, 'client name', client.name, LIMITS.nameLength, { required: true });
    checkText(problems, 'client email', client.email, LIMITS.emailLength);
    checkText(problems, 'client phone', client.phone, LIMITS.phoneLength);
    checkText(problems, 'client notes', client.notes, LIMITS.notesLength);
    checkText(problems, 'client size', client.size, LIMITS.sizeLength);
    const email = isStr(client.email) ? client.email.trim() : '';
    const phone = isStr(client.phone) ? client.phone.trim() : '';
    if (email && !EMAIL_RE.test(email)) problems.push('client email looks wrong');
    if (!email && !phone) problems.push('an email or phone number is needed so the maker can reply');
  }

  const profile = body.profile == null ? {} : body.profile;
  if (!isObj(profile)) problems.push('profile must be an object');
  else {
    if (profile.unit != null && profile.unit !== 'cm' && profile.unit !== 'in') problems.push('profile unit must be cm or in');
    if (profile.measurements != null) {
      if (!isObj(profile.measurements)) problems.push('profile measurements must be an object');
      else {
        const keys = Object.keys(profile.measurements);
        if (keys.length > LIMITS.measurements) problems.push(`at most ${LIMITS.measurements} measurements`);
        for (const k of keys) {
          const v = profile.measurements[k];
          const n = Number(isObj(v) ? v.value : v);
          if (BAD_KEYS.has(k) || k.length > 80) { problems.push('bad measurement name'); break; }
          if (!Number.isFinite(n) || n <= 0 || n > 1000) { problems.push(`measurement ${k} must be a positive number`); break; }
        }
      }
    }
  }
  if (body.route != null && body.route !== '' && !ROUTES.includes(body.route)) problems.push('unknown order route');

  const input = {
    lines: Array.isArray(lines) ? lines : [],
    client: isObj(client) ? {
      name: client.name, email: client.email, phone: client.phone, notes: client.notes, size: client.size,
    } : {},
    profile: isObj(profile) ? { name: profile.name, size: profile.size, unit: profile.unit, measurements: profile.measurements } : {},
    route: body.route,
  };
  return { problems, input };
}

// ---------- views ----------

/** What a client with the tracking token sees. */
function clientView(order) {
  return { order, timeline: timeline(order), estimateNote: ESTIMATE_NOTE };
}

function staffView(record) {
  return { ...clientView(record.order), version: record.version, nextStatuses: nextStatuses(record.order) };
}

function utcDay(d) {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
}

// ---------- defaults read from the tree ----------

async function readJson(rel) {
  try { return JSON.parse(await readFile(new URL(rel, import.meta.url), 'utf8')); } catch { return null; }
}

/** store/config.json and store/data/catalog.json, read once. Missing files give null. */
export async function loadDefaults() {
  const [config, catalogJson] = await Promise.all([readJson('../config.json'), readJson('../data/catalog.json')]);
  return { config: config || {}, catalog: catalogJson ? loadCatalog(catalogJson) : null };
}

function allowedOriginsFromEnv(env) {
  return String((env && env.PW_ALLOWED_ORIGINS) || '').split(',').map((s) => s.trim()).filter(Boolean);
}

// ---------- handlers ----------

/**
 * Build the three handlers around injected dependencies:
 *   store           StoreAdapter (store/api/store.mjs). Required.
 *   config          store/config.json ({markup, depositPct}); the request never sets these.
 *   catalog         loadCatalog() result; when set, apparel ids must exist and totals are re-estimated.
 *   allowedOrigins  exact origins for CORS (e.g. ['https://example.com']).
 *   now             () => Date. token: () => string.
 *   isStaff         (event) => boolean; default makeIsStaff() (staff group or scope, not just any authorizer).
 *   dailyOrdersPerCaller  POST /orders cap per source IP per UTC day (when the store has countRequest).
 *   log             (level, message, fields) for structured logs; never given personal data.
 */
export function makeHandlers(deps = {}) {
  const {
    store, config = {}, catalog = null, allowedOrigins = [],
    now = () => new Date(), token = defaultToken, isStaff = makeIsStaff(),
    dailyOrdersPerCaller = DAILY_ORDERS_PER_CALLER,
    log = () => {},
  } = deps;

  function wrap(name, fn) {
    return async (event = {}) => {
      const cors = corsHeaders(event, allowedOrigins);
      const method = (event.requestContext && event.requestContext.http && event.requestContext.http.method) || event.httpMethod;
      if (method === 'OPTIONS') return { statusCode: 204, headers: { ...cors, 'cache-control': 'no-store' }, body: '' };
      if (!store) return respond(503, { error: 'the order store is not configured' }, cors);
      try {
        const [status, body, extra] = await fn(event);
        return respond(status, body, { ...cors, ...(extra || {}) });
      } catch (err) {
        if (err instanceof HttpError) {
          const b = { error: err.message };
          if (err.problems) b.problems = err.problems;
          return respond(err.statusCode, b, cors);
        }
        if (err instanceof OrderError) return respond(400, { error: 'the order is not valid', problems: err.problems }, cors);
        log('error', `${name} failed`, { error: String((err && err.name) || 'Error') });
        return respond(500, { error: 'something went wrong; please try again' }, cors);
      }
    };
  }

  function numberParam(event) {
    const n = event.pathParameters && event.pathParameters.number;
    if (!isStr(n) || !parseOrderNumber(n)) throw new HttpError(400, 'the order number should look like PW-YYYYMMDD-NNNN');
    return n;
  }

  const createOrder = wrap('createOrder', async (event) => {
    const body = parseBody(event);
    const { problems, input } = validateCreateBody(body, { catalog });
    if (problems.length) throw new HttpError(400, 'the order is not valid', problems);

    const rawKey = header(event, 'idempotency-key');
    let idemKey = null;
    if (rawKey != null && rawKey !== '') {
      if (!isStr(rawKey) || rawKey.length > LIMITS.idempotencyKeyLength) throw new HttpError(400, 'Idempotency-Key is too long');
      // Bound to the request body: a reused key with a different order is a
      // different request, so it neither replays nor reveals someone else's number.
      idemKey = hashToken(`idem:${rawKey}:${hashToken(JSON.stringify(input))}`);
      const existing = await store.findByIdempotencyKey(idemKey);
      if (existing) return [200, { number: existing, replayed: true, estimateNote: ESTIMATE_NOTE }];
    }

    const date = now();
    const ip = sourceIp(event);
    if (ip && typeof store.countRequest === 'function' && dailyOrdersPerCaller > 0) {
      const seen = await store.countRequest(hashToken(`rate:${ip}`), utcDay(date));
      if (seen > dailyOrdersPerCaller) {
        throw new HttpError(429, 'too many orders from this connection today; please try again tomorrow or contact us');
      }
    }
    const counter = await store.nextCounter(utcDay(date));
    if (counter > MAX_COUNTER) throw new HttpError(503, 'the order book is full for today; please try again tomorrow');

    const lines = input.lines.map(normalizeLine).filter(Boolean);
    const pricingConfig = { markup: config.markup, depositPct: config.depositPct };
    let totals = null;
    if (catalog) {
      // Server-side estimate. Jewelry has no server price yet, so it is listed
      // as unpriced rather than trusting a figure sent by the browser.
      totals = cartTotals(lines, {
        env: catalog.env, pieces: catalog, markup: config.markup, depositPct: config.depositPct,
        jewelryPrice: () => null,
      });
    }
    const order = buildOrder({
      cart: lines, profile: input.profile, client: input.client, route: input.route,
      date, counter, config: pricingConfig, totals,
    });
    const tok = token();
    const iso = date.toISOString();
    try {
      await store.createOrder({ order, tokenHash: hashToken(tok), createdAt: iso, updatedAt: iso }, { idempotencyKey: idemKey });
    } catch (err) {
      if (err instanceof ConflictError && idemKey) {
        const existing = await store.findByIdempotencyKey(idemKey);
        if (existing) return [200, { number: existing, replayed: true, estimateNote: ESTIMATE_NOTE }];
      }
      if (err instanceof ConflictError) throw new HttpError(409, 'please try again');
      throw err;
    }
    log('info', 'order created', { number: order.number, lines: order.lines.length });
    // The token is returned once and never stored in clear.
    return [201, { number: order.number, token: tok, ...clientView(order) },
      { location: `/orders/${encodeURIComponent(order.number)}` }];
  });

  const getOrder = wrap('getOrder', async (event) => {
    const number = numberParam(event);
    const record = await store.getOrder(number);
    if (isStaff(event)) {
      if (!record) throw new HttpError(404, 'no order with that number');
      return [200, staffView(record)];
    }
    // Same answer for "no such order" and "wrong token", so numbers can't be probed.
    if (!record || !tokenMatches(header(event, 'x-order-token'), record.tokenHash)) {
      throw new HttpError(404, 'no order with that number and token');
    }
    return [200, clientView(record.order)];
  });

  const updateStatus = wrap('updateStatus', async (event) => {
    if (!isStaff(event)) throw new HttpError(403, 'staff only');
    const number = numberParam(event);
    const body = parseBody(event, 4 * 1024);
    const to = body.status;
    if (!STATUSES.includes(to)) throw new HttpError(400, 'unknown status', [`status must be one of ${STATUSES.join(', ')}`]);
    if (body.note != null && (!isStr(body.note) || body.note.length > LIMITS.statusNoteLength)) {
      throw new HttpError(400, `note must be text up to ${LIMITS.statusNoteLength} characters`);
    }
    const expected = body.expectedVersion;
    if (expected != null && (!Number.isInteger(expected) || expected < 1)) throw new HttpError(400, 'expectedVersion must be a positive whole number');

    // With expectedVersion the caller owns the race; without it, retry a few times.
    for (let attempt = 0; attempt < 3; attempt++) {
      const record = await store.getOrder(number);
      if (!record) throw new HttpError(404, 'no order with that number');
      if (expected != null && record.version !== expected) {
        throw new HttpError(409, 'the order changed since you loaded it', [`current version is ${record.version}`]);
      }
      let order;
      try {
        order = transition(record.order, to, { now: now(), note: body.note });
      } catch (err) {
        if (err instanceof OrderError) throw new HttpError(409, 'that status change is not allowed', err.problems);
        throw err;
      }
      try {
        const saved = await store.updateOrder(number, { ...record, order, updatedAt: order.history[order.history.length - 1].at }, record.version);
        log('info', 'order status changed', { number, status: to });
        return [200, staffView(saved)];
      } catch (err) {
        if (err instanceof NotFoundError) throw new HttpError(404, 'no order with that number');
        if (!(err instanceof ConflictError) || expected != null) {
          if (err instanceof ConflictError) throw new HttpError(409, 'the order changed since you loaded it');
          throw err;
        }
      }
    }
    throw new HttpError(409, 'the order is being changed by someone else; please reload');
  });

  return { createOrder, getOrder, updateStatus };
}

// ---------- default exports for Lambda ----------

let active = null;
let activeReady = null;

/** Set the dependencies the exported handlers use (call once at cold start). */
export function configure(deps) {
  active = makeHandlers(deps);
  activeReady = Promise.resolve(active);
  return active;
}

/**
 * Without configure(): config and catalogue come from the tree, CORS origins
 * from PW_ALLOWED_ORIGINS, and the store is MemoryStore only when
 * PW_STORE=memory (local development). Otherwise the handlers answer 503.
 */
function ready() {
  if (!activeReady) {
    activeReady = loadDefaults().then(({ config, catalog }) => {
      const env = process.env;
      active = makeHandlers({
        store: env.PW_STORE === 'memory' ? new MemoryStore() : null,
        config, catalog, allowedOrigins: allowedOriginsFromEnv(env),
        isStaff: isStaffFromEnv(env),
        log: (level, message, fields) => console[level === 'error' ? 'error' : 'log'](JSON.stringify({ level, message, ...fields })),
      });
      return active;
    });
  }
  return activeReady;
}

export const createOrder = async (event) => (await ready()).createOrder(event);
export const getOrder = async (event) => (await ready()).getOrder(event);
export const updateStatus = async (event) => (await ready()).updateStatus(event);
