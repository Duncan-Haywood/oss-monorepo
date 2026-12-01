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
  const jPath = join(root, 'jewelry', 'catalog.json');
  if (existsSync(jPath)) {
    try {
      const j = readJson(jPath);
      jewelry = Array.isArray(j) ? j : j.jewelry || j.items || j.pieces || [];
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
