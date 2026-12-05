#!/usr/bin/env node
// Builds store/data/catalog.json from apparel/pieces/*.json, the shared
// environments/measurements files and (if present) jewelry/catalog.json.
// Usage: node store/build.mjs   (from anywhere)
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const STORE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(STORE, '..');

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

const round = (x) => Math.round(x);

/**
 * The jewelry line (jewelry/catalog.json, built by the jewelry session) gives
 * each variant an estimated MAKING cost (casting, setting, stones) in
 * cost_estimate_usd. The store sells at cost plus the same markup as apparel,
 * so priceRange = making cost x (1 + markup), shown as an estimate. Only the
 * fields a shopper needs are copied; internal scores and ranks are not.
 */
function jewelryDescription(it, variants) {
  const base = typeof it.description === 'string' ? it.description.trim() : '';
  const lead = base ? base[0].toUpperCase() + base.slice(1).replace(/\.?$/, '.') : '';
  const metal = (Array.isArray(it.options) ? it.options : []).find((o) => o && o.id === 'metal');
  let metalText = metal && Array.isArray(metal.values) && metal.values.length ? metal.values.join(' or ') : 'Sterling silver 925';
  // Catalogue v2 lists one variant per metal: name the gold finishes too.
  const v2Metals = new Set(variants.map((v) => v && v.metal).filter(Boolean));
  if (!metal && [...v2Metals].some((m) => m !== 'silver')) metalText = 'Sterling silver 925, or gold plate or gold vermeil over sterling';
  const allSilver = variants.some((v) => v && (v.id === 'silver-only' || v.stones === false));
  const stones = Number(it.stone_count) > 0 ? `, set with cubic zirconia (CZ) stones${allSilver ? '; also available in all silver' : ''}` : '';
  return `${lead} ${metalText}${stones}. Made to order.`.trim();
}

/**
 * Catalogue v2 (jewelry/catalog.json `schema: 2`, from make_store_catalog.py)
 * gives one variant per metal and stone choice, each with a making cost
 * (`at_cost`) and a price at the catalogue's markup (`price`). v1 gave a
 * `cost_estimate_usd` range per variant. Both are read here: a v2 file read
 * as v1 left every piece with no price and empty variants (2026-12-01).
 */
function isV2Variant(v) {
  return !!v && typeof v === 'object' && typeof v.metal === 'string' && Number.isFinite(v.price);
}

export function toStoreJewelry(it, markup = 0.5, ctx = {}) {
  const variants = Array.isArray(it.variants) ? it.variants : [];
  const v2 = variants.filter(isV2Variant);
  if (v2.length) return toStoreJewelryV2(it, v2, markup, ctx);
  const costs = variants.map((v) => v && v.cost_estimate_usd).filter((c) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite));
  const costRange = costs.length ? [Math.min(...costs.map((c) => c[0])), Math.max(...costs.map((c) => c[1]))] : null;
  const type = typeof it.type === 'string' ? it.type : 'jewelry';
  return {
    id: String(it.id),
    name: String(it.name || it.id),
    category: type,
    type,
    // The jewelry session costs stones as cubic zirconia (CZ) in sterling
    // silver 925; say so plainly so no shopper reads the stones as diamonds.
    description: jewelryDescription(it, variants),
    stoneCount: Number.isFinite(it.stone_count) ? it.stone_count : undefined,
    stones: Array.isArray(it.stones) ? it.stones.map((s) => ({ shape: s.shape, sizeMm: s.size_mm, color: s.color, setting: s.setting, qty: s.qty })) : [],
    variants: variants.map((v) => ({ id: v.id, label: v.label || v.name || v.id, grams925: v.grams_925 })),
    options: Array.isArray(it.options) ? it.options : [],
    madeToOrder: it.made_to_order !== false,
    costRange,
    priceRange: costRange ? [round(costRange[0] * (1 + markup)), round(costRange[1] * (1 + markup))] : null,
    markup,
  };
}

function toStoreJewelryV2(it, variants, markup, ctx) {
  const type = typeof it.type === 'string' ? it.type : 'jewelry';
  const metals = ctx.metals || {};
  const costs = variants.map((v) => v.at_cost).filter((c) => Number.isFinite(c) && c > 0);
  const prices = variants.map((v) => v.price).filter((c) => Number.isFinite(c) && c > 0);
  const set = it.set && ctx.sets ? ctx.sets[it.set] : null;
  // The render is a picture of the CAD model (render_all.py, make_web_assets.py),
  // not a photograph and not AI: the page labels it "CAD render".
  const image = typeof ctx.imageFor === 'function' ? ctx.imageFor(String(it.id)) : null;
  return {
    id: String(it.id),
    name: String(it.name || it.id),
    category: type,
    type,
    description: jewelryDescription(it, variants),
    stoneCount: Number.isFinite(it.stone_count) ? it.stone_count : undefined,
    stones: Array.isArray(it.stones) ? it.stones.map((s) => ({ shape: s.shape, sizeMm: s.size_mm, color: s.color, setting: s.setting, qty: s.qty })) : [],
    // Compact variants (lib/catalog.mjs expandVariant restores id and label):
    // 24 variants on ~700 pieces made the full form the largest part of the file.
    variants: variants.map((v) => {
      if (ctx.metalNames && !Object.hasOwn(ctx.metalNames, v.metal)) {
        ctx.metalNames[v.metal] = v.metal_name || (metals[v.metal] && metals[v.metal].name) || v.metal;
      }
      return { m: v.metal, ...(v.stones === false ? { n: 1 } : {}), g: v.grams, c: v.at_cost, p: v.price };
    }),
    options: [],
    madeToOrder: it.made_to_order !== false,
    costRange: costs.length ? [Math.min(...costs), Math.max(...costs)] : null,
    priceRange: prices.length ? [Math.min(...prices), Math.max(...prices)] : null,
    markup: Number.isFinite(ctx.markup) ? ctx.markup : markup,
    ...(set ? { set: { id: String(it.set), theme: String(set.theme || it.set) } } : {}),
    ...(image ? { image } : {}),
    ...(typeof ctx.web3dFor === 'function' ? ctx.web3dFor(String(it.id)) : {}),
  };
}

/**
 * The 3D model for a piece and its try-on type, from jewelry/web3d-index.json
 * (written by jewelry/src/pack_web3d.py). A model is a byte range of a per-set
 * pack in store/web3d/: {model: {pack, offset, length}, tryOn} or {}.
 */
export function web3dFor(id, index, store = STORE) {
  const m = index && index.models && Object.hasOwn(index.models, id) ? index.models[id] : null;
  if (!m || !/^web3d\/[\w-]+-pack\.glb$/.test(String(m.pack))) return {};
  if (!Number.isInteger(m.offset) || !Number.isInteger(m.length) || m.offset < 0 || m.length <= 0) return {};
  if (!existsSync(join(store, m.pack))) return {};
  const tryOn = typeof m.type === 'string' && /^[a-z]+$/.test(m.type) ? m.type : '';
  return { model: { pack: m.pack, offset: m.offset, length: m.length }, ...(tryOn ? { tryOn } : {}) };
}

// Spec inspiration (reference links, notes on others' trade dress) is for
// makers and tech packs only. It is never copied into the public catalogue.

// Environmental claims (organic, recycled, certified) need a supplier's
// document before they can be made (FTC Green Guides, UK CMA Green Claims
// Code). Until one is on file, the public catalogue states them as options
// subject to documentation. URLs never reach the public catalogue.
const CLAIM_RE = /\b(organic|recycled|regenerated|certified)\b/i;
const CLAIM_NOTE = ' (only where the supplier documents it)';
export function publicText(s) {
  if (typeof s !== 'string') return s;
  let t = s.replace(/\bhttps?:\/\/\S+/gi, '').replace(/\bOrganic certified\b/g, 'Organic cotton').replace(/\s{2,}/g, ' ').trim();
  if (CLAIM_RE.test(t) && !t.includes(CLAIM_NOTE)) t += CLAIM_NOTE;
  return t;
}
export function publicDeep(v) {
  if (typeof v === 'string') return publicText(v);
  if (Array.isArray(v)) return v.map(publicDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, publicDeep(x)]));
  return v;
}

export function toStorePiece(p) {
  const flats = { front: p.flats?.front || '', back: p.flats?.back || '' };
  return { ...publicDeep(storeFields(p)), flats };
}

function storeFields(p) {
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    occasion: p.occasion || [],
    description: p.description,
    designDetails: p.design_details || [],
    colourways: p.colourways || [],
    sizeRange: p.size_range || [],
    tailoringOptions: p.tailoring_options || [],
    materials: p.materials || [],
    trims: p.trims || [],
    labourMinutes: p.labour_minutes,
    mtmMeasurements: p.mtm_measurements || [],
  };
}

export function build({ root = ROOT, out = join(STORE, 'data', 'catalog.json') } = {}) {
  const piecesDir = join(root, 'apparel', 'pieces');
  const apparel = [];
  const problems = [];
  for (const f of readdirSync(piecesDir).filter((n) => n.endsWith('.json')).sort()) {
    try {
      const p = readJson(join(piecesDir, f));
      if (!p.id || !p.name || !p.category) { problems.push(`${f}: missing id/name/category`); continue; }
      apparel.push(toStorePiece(p));
    } catch (e) {
      problems.push(`${f}: ${e.message}`);
    }
  }
  apparel.sort((a, b) => a.id.localeCompare(b.id));

  let jewelry = [];
  const jewelryMetals = {};
  const jPath = join(root, 'jewelry', 'catalog.json');
  if (existsSync(jPath)) {
    try {
      const j = readJson(jPath);
      const items = Array.isArray(j) ? j : j.jewelry || j.items || j.pieces || [];
      const config = existsSync(join(STORE, 'config.json')) ? readJson(join(STORE, 'config.json')) : {};
      const idxPath = join(root, 'jewelry', 'web3d-index.json');
      const web3dIndex = existsSync(idxPath) ? readJson(idxPath) : null;
      const ctx = {
        metals: j.metals || {},
        sets: Object.fromEntries((Array.isArray(j.sets) ? j.sets : []).filter((x) => x && x.id).map((x) => [x.id, x])),
        markup: Number.isFinite(j.markup_pct) ? j.markup_pct : undefined,
        imageFor: (id) => {
          const rel = `img/jewelry/pieces/${id}.webp`;
          return /^[\w-]+$/.test(id) && existsSync(join(STORE, rel)) ? rel : null;
        },
        web3dFor: (id) => web3dFor(id, web3dIndex),
        metalNames: jewelryMetals,
      };
      jewelry = items.filter((it) => it && it.id).map((it) => toStoreJewelry(it, config.markup ?? 0.5, ctx));
    } catch (e) {
      problems.push(`jewelry/catalog.json: ${e.message}`);
    }
  }

  const catalog = {
    generatedFrom: {
      apparel: relative(root, piecesDir) + '/*.json',
      jewelry: existsSync(jPath) ? 'jewelry/catalog.json' : null,
      pieces: apparel.length,
    },
    env: readJson(join(root, 'apparel', 'environments.json')),
    measure: readJson(join(root, 'apparel', 'measurements.json')),
    apparel,
    jewelry,
    jewelryMetals,
  };
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(catalog) + '\n');
  return { catalog, problems, out };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { catalog, problems, out } = build();
  for (const p of problems) console.warn('skip', p);
  console.log(`wrote ${relative(process.cwd(), out)}: ${catalog.apparel.length} apparel, ${catalog.jewelry.length} jewelry`);
}
