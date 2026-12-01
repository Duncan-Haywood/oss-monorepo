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

function inspirationNote(insp) {
  if (!insp) return '';
  if (typeof insp === 'string') return insp;
  return [insp.source, insp.ip_notes].filter(Boolean).join('. ').replace(/\.\./g, '.');
}

export function toStorePiece(p) {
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
    flats: { front: p.flats?.front || '', back: p.flats?.back || '' },
    mtmMeasurements: p.mtm_measurements || [],
    inspirationNote: inspirationNote(p.inspiration),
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
