/**
 * Does the nonprofits industry page still quote Grant Autopilot's real prices?
 *
 * `industries/nonprofits/` (industry-nonprofits.mjs) copies Grant Autopilot's
 * plan table from https://marisstella.app/grants/pricing. The grants app lives
 * in private-monorepo and re-prices on its own schedule, so a copy here goes
 * stale silently: between 2026-11-24 and 2026-12-01 this site said $5/$20/$100
 * a month while the pricing page said $10/$29/$149. Quoting a price we do not
 * charge is a marketing-honesty problem (`prompts/goals.md`, guardrails), and
 * re-reading the page by hand is a chore software does at full quality.
 *
 * This reads the pricing page's own schema.org `Offer` list (the JSON-LD the
 * page already publishes for search engines) and compares each plan's monthly
 * and yearly price with `GRANT_AUTOPILOT.plans`.
 *
 *   node platform/pages/grants-price-check.mjs            # fetch the live page
 *   node platform/pages/grants-price-check.mjs --file=x   # check a saved copy
 *
 * Exit 0: they agree. Exit 1: drift (each difference printed). Exit 2: the
 * page could not be read or carries no offers, which is not proof of drift.
 * Report-only and network-bound, so it is not part of the unit tests; the
 * comparison itself (`comparePlans`) is tested offline.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GRANT_AUTOPILOT } from './industry-nonprofits.mjs';

/** Every JSON-LD object in `html`, flattened through `@graph`. */
export function jsonLdNodes(html) {
  const out = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    let data;
    try {
      data = JSON.parse(m[1]);
    } catch {
      continue;
    }
    const walk = (n) => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (!n || typeof n !== 'object') return;
      out.push(n);
      if (n['@graph']) walk(n['@graph']);
    };
    walk(data);
  }
  return out;
}

/**
 * The plans the pricing page offers: [{ name, monthlyUsd, yearlyUsd }]. The
 * plan name is the offer name with the product name stripped
 * ("Grant Autopilot Starter" -> "Starter").
 */
export function livePlans(html, productName = GRANT_AUTOPILOT.name) {
  const plans = [];
  for (const node of jsonLdNodes(html)) {
    const types = [].concat(node['@type'] ?? []);
    if (!types.includes('Product') || !Array.isArray(node.offers)) continue;
    for (const offer of node.offers) {
      const name = String(offer.name ?? '').replace(new RegExp(`^${productName}\\s+`), '').trim();
      const specs = [].concat(offer.priceSpecification ?? []);
      const pick = (unit) => {
        const s = specs.find((x) => x.unitCode === unit);
        return s ? Number(s.price) : null;
      };
      plans.push({ name, monthlyUsd: pick('MON') ?? Number(offer.price), yearlyUsd: pick('ANN') });
    }
  }
  return plans;
}

/** Differences between our copy and the live plans, as readable lines. */
export function comparePlans(ours, live) {
  const diffs = [];
  const byName = new Map(live.map((p) => [p.name, p]));
  for (const p of ours) {
    const l = byName.get(p.name);
    if (!l) {
      diffs.push(`${p.name}: on our page, not offered on the pricing page`);
      continue;
    }
    if (l.monthlyUsd !== p.monthlyUsd) diffs.push(`${p.name} monthly: ours $${p.monthlyUsd}, live $${l.monthlyUsd}`);
    if (l.yearlyUsd !== null && l.yearlyUsd !== p.yearlyUsd) diffs.push(`${p.name} yearly: ours $${p.yearlyUsd}, live $${l.yearlyUsd}`);
    byName.delete(p.name);
  }
  for (const name of byName.keys()) diffs.push(`${name}: offered on the pricing page, missing from ours`);
  return diffs;
}

async function main() {
  const file = process.argv.find((a) => a.startsWith('--file='))?.slice(7);
  let html;
  try {
    if (file) html = await readFile(file, 'utf8');
    else {
      const res = await fetch(GRANT_AUTOPILOT.pricingUrl, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      html = await res.text();
    }
  } catch (e) {
    console.error(`could not read ${file ?? GRANT_AUTOPILOT.pricingUrl}: ${e.message}`);
    return 2;
  }
  const live = livePlans(html);
  if (!live.length) {
    console.error('the pricing page carries no schema.org offers; check it by hand');
    return 2;
  }
  const diffs = comparePlans(GRANT_AUTOPILOT.plans, live);
  if (!diffs.length) {
    console.log(`industries/nonprofits matches ${GRANT_AUTOPILOT.pricingUrl}: ${live.map((p) => `${p.name} $${p.monthlyUsd}`).join(', ')}`);
    return 0;
  }
  console.log(`industries/nonprofits quotes stale Grant Autopilot prices; update GRANT_AUTOPILOT in platform/pages/industry-nonprofits.mjs:`);
  for (const d of diffs) console.log(`  - ${d}`);
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => process.exit(code));
}
