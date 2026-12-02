// Measurement profile: pure logic, no DOM. Works in the browser and in Node.
//
// Source of truth for the measurement list, the piece groups and the
// cross-checks is apparel/measurements.json (copied into
// store/data/catalog.json as `measure` by store/build.mjs). Pass that object
// as `measure` to the functions below.
//
// Profile shape (values are ALWAYS stored in cm; `units` is only the display
// preference):
//   {version: 1, name, units: 'cm'|'in', values: {id: number}, notes,
//    updatedAt: ISO string|null}
//
// Persistence: anything with getItem/setItem/removeItem (localStorage in the
// browser), every access in try/catch. Measurements live only in the
// visitor's browser until they send an order.
//
// The cross-checks in measurements.json are small expressions such as
// "waist_to_floor > height * 0.5 && waist_to_floor < height * 0.72". They are
// evaluated by a tiny parser below, never with eval/Function: only numbers,
// measurement ids, + - * /, comparisons, &&, ||, ! and parentheses.

export const STORAGE_KEY = 'pw.measure.v1';
export const UNITS = ['cm', 'in'];
export const CM_PER_IN = 2.54;

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

// ---------------------------------------------------------------- units

/** cm -> inches (unrounded). */
export const cmToIn = (cm) => Number(cm) / CM_PER_IN;
/** inches -> cm (unrounded). */
export const inToCm = (inch) => Number(inch) * CM_PER_IN;

/** Convert between 'cm' and 'in'. Returns NaN for non-numeric input. */
export function convert(value, from = 'cm', to = 'cm') {
  const n = typeof value === 'string' ? parseNumber(value) : Number(value);
  if (!Number.isFinite(n)) return NaN;
  if (from === to) return n;
  if (from === 'cm' && to === 'in') return cmToIn(n);
  if (from === 'in' && to === 'cm') return inToCm(n);
  throw new Error(`unknown unit: ${from} -> ${to}`);
}

/** Parse user input: accepts "84", "84.5", "84,5", " 33 1/4 ". Returns NaN if unreadable. */
export function parseNumber(text) {
  if (typeof text === 'number') return text;
  const s = str(text).replace(',', '.');
  if (!s) return NaN;
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/); // "33 1/4"
  if (m && Number(m[3]) !== 0) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = s.match(/^(\d+)\/(\d+)$/); // "3/4"
  if (m && Number(m[2]) !== 0) return Number(m[1]) / Number(m[2]);
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

/** Round for display: cm to 0.5, inches to 0.25 (a tape's usual marks). */
export function roundFor(value, unit = 'cm') {
  const step = unit === 'in' ? 0.25 : 0.5;
  return Math.round(Number(value) / step) * step;
}

/** A stored cm value as display text in `unit`, e.g. "84.5 cm" or "33.25 in". '' if missing. */
export function formatValue(cm, unit = 'cm') {
  if (cm == null || !Number.isFinite(Number(cm))) return '';
  const v = roundFor(convert(cm, 'cm', unit), unit);
  return `${Number(v.toFixed(2))} ${unit}`;
}

// ---------------------------------------------------------------- profile

/** A fresh, empty profile. */
export function createProfile(init = {}) {
  return normalizeProfile({ ...init });
}

const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']); // never copied into a dictionary

/** Coerce anything (e.g. parsed localStorage JSON) into a valid profile. Bad values are dropped. */
export function normalizeProfile(p) {
  const src = isObj(p) ? p : {};
  const values = {};
  if (isObj(src.values)) {
    for (const [k, v] of Object.entries(src.values)) {
      const id = str(k);
      const n = typeof v === 'string' ? parseNumber(v) : Number(v);
      if (id && !BAD_KEYS.has(id) && v !== null && v !== '' && Number.isFinite(n) && n >= 0) values[id] = n;
    }
  }
  return {
    version: 1,
    name: str(src.name).slice(0, 120),
    units: UNITS.includes(src.units) ? src.units : 'cm',
    values,
    notes: str(src.notes).slice(0, 2000),
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : null,
  };
}

/**
 * Set one measurement. `value` is in `unit` (default: the profile's units);
 * it is stored in cm. Empty/null/unreadable input clears the measurement.
 * Returns a new profile (the input is not mutated).
 */
export function setMeasurement(profile, id, value, unit, now = new Date()) {
  const p = normalizeProfile(profile);
  const key = str(id);
  if (!key) return p;
  const u = unit || p.units;
  const cm = value == null || value === '' ? NaN : convert(value, u, 'cm');
  const values = { ...p.values };
  if (Number.isFinite(cm) && cm >= 0) values[key] = Math.round(cm * 100) / 100;
  else delete values[key];
  return { ...p, values, updatedAt: now.toISOString() };
}

/** A measurement in `unit` (default the profile's units), or null if not given. */
export function getMeasurement(profile, id, unit) {
  const p = normalizeProfile(profile);
  const v = p.values[id];
  return v == null ? null : convert(v, 'cm', unit || p.units);
}

/** Change the display unit only; stored values stay in cm. */
export function setUnits(profile, units) {
  const p = normalizeProfile(profile);
  return { ...p, units: UNITS.includes(units) ? units : p.units };
}

export function loadProfile(storage) {
  try {
    const raw = storage && storage.getItem(STORAGE_KEY);
    return createProfile(raw ? JSON.parse(raw) : {});
  } catch {
    return createProfile();
  }
}

/** Returns true if saved; false if storage is unavailable (private window, quota). */
export function saveProfile(storage, profile) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(normalizeProfile(profile)));
    return true;
  } catch {
    return false;
  }
}

export function clearProfile(storage) {
  try {
    storage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- which items

const measureOf = (measure) => (isObj(measure) && isObj(measure.measure) ? measure.measure : measure || {});

function categoryOf(x) {
  if (typeof x === 'string') return x;
  if (isObj(x)) return str(x.category);
  return '';
}

/**
 * Which measurement groups the given pieces need. `pieces` may be catalogue
 * pieces ({category}), cart-line/piece pairs, or bare category strings.
 * 'always' is always included; 'both' is included when upper or lower is.
 */
// Accessories differ too much for one group (a belt needs a waist and hip,
// gloves a hand and wrist, a scarf nothing), so an accessory adds only the
// canonical items its own spec's measurement list names.
const ACCESSORY_ITEMS = [
  [/\bwaist\b/i, ['waist']],
  [/\bhip\b/i, ['high_hip', 'hip']],
  [/\b(hand|knuckle|finger)/i, ['hand']],
  [/\bwrist\b/i, ['wrist']],
  [/\bneck circumference\b/i, ['neck']],
  [/\bhead circumference\b/i, ['head']],
  [/\b(shoe size|foot length)\b/i, ['foot_length']],
  [/\bcalf\b/i, ['calf']],
];

export function accessoryItems(pieces) {
  const ids = new Set();
  for (const p of (Array.isArray(pieces) ? pieces : [pieces]).filter(Boolean)) {
    if (categoryOf(p) !== 'accessory') continue;
    const list = p.mtmMeasurements || p.mtm_measurements || [];
    const text = (Array.isArray(list) ? list : []).join(' ');
    for (const [re, items] of ACCESSORY_ITEMS) if (re.test(text)) items.forEach((i) => ids.add(i));
  }
  return ids;
}

export function neededGroups(pieces, measure) {
  const m = measureOf(measure);
  const all = (Array.isArray(pieces) ? pieces : [pieces]).filter(Boolean);
  const cats = new Set(all.map(categoryOf).filter((c) => c && c !== 'accessory'));
  const groups = new Set(['always']);
  for (const [g, list] of Object.entries(isObj(m.groups) ? m.groups : {})) {
    if (Array.isArray(list) && list.some((c) => cats.has(c))) groups.add(g);
  }
  if (groups.has('upper') || groups.has('lower')) groups.add('both');
  return groups;
}

/**
 * The canonical measurement items needed for the pieces in the cart, in
 * measurements.json order. With no apparel pieces this is just the
 * 'always' items (height).
 */
export function neededItems(pieces, measure) {
  const m = measureOf(measure);
  const groups = neededGroups(pieces, m);
  const extra = accessoryItems(pieces);
  return (Array.isArray(m.items) ? m.items : []).filter((i) => i && (groups.has(i.group) || extra.has(i.id)));
}

/**
 * Piece-specific notes the maker also asks for (each piece's free-text
 * mtmMeasurements), de-duplicated, with the piece ids that ask. These are
 * not validated; show them as "your maker may also ask for".
 */
export function pieceExtras(pieces) {
  const out = new Map();
  for (const p of Array.isArray(pieces) ? pieces : []) {
    if (!isObj(p)) continue;
    const list = p.mtmMeasurements || p.mtm_measurements || [];
    for (const label of Array.isArray(list) ? list : []) {
      const l = str(label);
      if (!l) continue;
      const k = l.toLowerCase();
      if (!out.has(k)) out.set(k, { label: l, pieces: [] });
      if (p.id && !out.get(k).pieces.includes(p.id)) out.get(k).pieces.push(p.id);
    }
  }
  return [...out.values()];
}

// ---------------------------------------------------------------- safe evaluator

const TOKEN = /\s*(?:(\d+\.?\d*|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|(&&|\|\||<=|>=|==|!=|[<>+\-*/()!]))/y;

function tokenize(src) {
  const out = [];
  const s = String(src);
  TOKEN.lastIndex = 0;
  let i = 0;
  while (i < s.length) {
    if (/^\s*$/.test(s.slice(i))) break;
    TOKEN.lastIndex = i;
    const m = TOKEN.exec(s);
    if (!m) throw new SyntaxError(`unexpected input at ${i} in rule: ${s}`);
    if (m[1] !== undefined) out.push({ t: 'num', v: Number(m[1]) });
    else if (m[2] !== undefined) out.push({ t: 'id', v: m[2] });
    else out.push({ t: 'op', v: m[3] });
    i = TOKEN.lastIndex;
  }
  return out;
}

/**
 * Compile a rule into an AST. Grammar (lowest precedence first):
 *   or   := and ('||' and)*
 *   and  := cmp ('&&' cmp)*
 *   cmp  := add (('<'|'<='|'>'|'>='|'=='|'!=') add)?
 *   add  := mul (('+'|'-') mul)*
 *   mul  := un  (('*'|'/') un)*
 *   un   := ('!'|'-') un | num | id | '(' or ')'
 */
export function compileRule(src) {
  const toks = tokenize(src);
  let pos = 0;
  const peek = () => toks[pos];
  const isOp = (...ops) => peek() && peek().t === 'op' && ops.includes(peek().v);
  const take = () => toks[pos++];

  function or() {
    let l = and();
    while (isOp('||')) { take(); l = { op: '||', l, r: and() }; }
    return l;
  }
  function and() {
    let l = cmp();
    while (isOp('&&')) { take(); l = { op: '&&', l, r: cmp() }; }
    return l;
  }
  function cmp() {
    const l = add();
    if (isOp('<', '<=', '>', '>=', '==', '!=')) { const op = take().v; return { op, l, r: add() }; }
    return l;
  }
  function add() {
    let l = mul();
    while (isOp('+', '-')) { const op = take().v; l = { op, l, r: mul() }; }
    return l;
  }
  function mul() {
    let l = un();
    while (isOp('*', '/')) { const op = take().v; l = { op, l, r: un() }; }
    return l;
  }
  function un() {
    const t = take();
    if (!t) throw new SyntaxError(`unexpected end of rule: ${src}`);
    if (t.t === 'num') return { num: t.v };
    if (t.t === 'id') return { id: t.v };
    if (t.v === '!') return { op: '!', x: un() };
    if (t.v === '-') return { op: 'neg', x: un() };
    if (t.v === '(') {
      const e = or();
      const c = take();
      if (!c || c.v !== ')') throw new SyntaxError(`missing ) in rule: ${src}`);
      return e;
    }
    throw new SyntaxError(`unexpected ${t.v} in rule: ${src}`);
  }

  const ast = or();
  if (pos !== toks.length) throw new SyntaxError(`trailing input in rule: ${src}`);
  return ast;
}

/** Identifiers a compiled rule reads. */
export function ruleVars(ast, out = new Set()) {
  if (!ast) return out;
  if (ast.id) out.add(ast.id);
  for (const k of ['l', 'r', 'x']) if (ast[k]) ruleVars(ast[k], out);
  return out;
}

/** Evaluate a compiled rule (or rule text) against {id: number}. Unknown ids throw. */
export function evalRule(rule, vars) {
  const ast = typeof rule === 'string' ? compileRule(rule) : rule;
  const ev = (n) => {
    if ('num' in n) return n.num;
    if ('id' in n) {
      if (!Object.prototype.hasOwnProperty.call(vars, n.id)) throw new ReferenceError(`unknown measurement in rule: ${n.id}`);
      return Number(vars[n.id]);
    }
    switch (n.op) {
      case '!': return !ev(n.x);
      case 'neg': return -ev(n.x);
      case '&&': return Boolean(ev(n.l)) && Boolean(ev(n.r));
      case '||': return Boolean(ev(n.l)) || Boolean(ev(n.r));
      case '+': return ev(n.l) + ev(n.r);
      case '-': return ev(n.l) - ev(n.r);
      case '*': return ev(n.l) * ev(n.r);
      case '/': return ev(n.l) / ev(n.r);
      case '<': return ev(n.l) < ev(n.r);
      case '<=': return ev(n.l) <= ev(n.r);
      case '>': return ev(n.l) > ev(n.r);
      case '>=': return ev(n.l) >= ev(n.r);
      case '==': return ev(n.l) === ev(n.r);
      case '!=': return ev(n.l) !== ev(n.r);
      default: throw new Error(`bad rule node: ${n.op}`);
    }
  };
  return ev(ast);
}

const compiled = new WeakMap();
function compiledChecks(m) {
  if (compiled.has(m)) return compiled.get(m);
  const list = (Array.isArray(m.checks) ? m.checks : []).map((c) => {
    try {
      const ast = compileRule(c.rule);
      const needs = Array.isArray(c.if) && c.if.length ? c.if.map(str) : [...ruleVars(ast)];
      return { ...c, ast, needs, error: null };
    } catch (e) {
      return { ...c, ast: null, needs: [], error: e.message };
    }
  });
  compiled.set(m, list);
  return list;
}

// ---------------------------------------------------------------- validate

/**
 * Check a profile. Returns {ok, warnings}, where each warning is
 *   {type: 'range', id, label, value, min, max, msg}   value outside min..max (cm)
 *   {type: 'check', ids, rule, msg}                    a cross-check failed
 * Only measurements that are present are checked; missing ones are reported
 * by completeness(). Pass `items` (e.g. from neededItems) to limit range
 * checks to those items. These are prompts to re-measure, not hard errors:
 * bodies vary, so a page should let the client confirm and continue.
 */
export function validate(profile, measure, { items } = {}) {
  const m = measureOf(measure);
  const p = normalizeProfile(profile);
  const vals = p.values;
  const warnings = [];
  const list = Array.isArray(items) ? items : Array.isArray(m.items) ? m.items : [];
  for (const it of list) {
    if (!it || !(it.id in vals)) continue;
    const v = vals[it.id];
    const lo = Number(it.min);
    const hi = Number(it.max);
    if ((Number.isFinite(lo) && v < lo) || (Number.isFinite(hi) && v > hi)) {
      warnings.push({
        type: 'range', id: it.id, label: it.label || it.id, value: v, min: lo, max: hi,
        msg: `${it.label || it.id}: ${formatValue(v, p.units)} is outside the usual ${formatValue(lo, p.units)} to ${formatValue(hi, p.units)}. Please re-check it.`,
      });
    }
  }
  for (const c of compiledChecks(m)) {
    if (!c.ast || !c.needs.every((id) => id in vals)) continue;
    let pass = true;
    try { pass = Boolean(evalRule(c.ast, vals)); } catch { pass = true; }
    if (!pass) warnings.push({ type: 'check', ids: c.needs, rule: c.rule, msg: str(c.msg) || `Check failed: ${c.rule}` });
  }
  return { ok: warnings.length === 0, warnings };
}

/** Checks in measurements.json that failed to compile (for a test or build step). */
export function brokenChecks(measure) {
  return compiledChecks(measureOf(measure)).filter((c) => c.error).map((c) => ({ rule: c.rule, error: c.error }));
}

// ---------------------------------------------------------------- completeness

/**
 * How much of `items` (default: every item) the profile has filled in.
 * Returns {needed, filled, missing: [ids], pct (0..100 integer), complete}.
 * With nothing needed, pct is 100 and complete is true.
 */
export function completeness(profile, items) {
  const p = normalizeProfile(profile);
  const list = (Array.isArray(items) ? items : []).filter((i) => i && i.id);
  const missing = list.filter((i) => !(i.id in p.values)).map((i) => i.id);
  const needed = list.length;
  const filled = needed - missing.length;
  return { needed, filled, missing, pct: needed ? Math.floor((filled / needed) * 100) : 100, complete: missing.length === 0 };
}

/** The measurements an order should carry: the needed ids only, in cm, labelled. */
export function orderMeasurements(profile, items) {
  const p = normalizeProfile(profile);
  const out = {};
  for (const i of Array.isArray(items) ? items : []) if (i && i.id in p.values) out[i.id] = p.values[i.id];
  return out;
}
