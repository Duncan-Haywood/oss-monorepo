// Our story page (story.html): why the brand is called Für Leya, and where the
// money from each sale goes. The running totals come from data/reinvest.json
// through lib/reinvest.mjs; the design counts come from data/catalog.json.
//
// Pure helpers are exported for Node tests (js/story.test.mjs); the DOM part
// runs only in a browser. Ledger labels reach the DOM only via esc().

import { loadCatalog } from '../lib/catalog.mjs';
import { summarize, money, splitSentence } from '../lib/reinvest.mjs';
import { esc, setHTML } from '../assets/layout.js';
import * as usage from '../assets/usage.js';

const KIND_LABEL = { sale: 'Sale (our margin)', design: 'New design', wardrobe: "Leya's wardrobe" };

/** HTML for the three headline totals. */
export function totalsHTML(s, currency = 'USD') {
  const tile = (value, label) => `<div class="card st-tile"><p class="st-tile__value">${esc(value)}</p><p class="st-tile__label">${esc(label)}</p></div>`;
  return [
    tile(money(s.marginIn, currency), `Margin from ${s.sales} sale${s.sales === 1 ? '' : 's'}`),
    tile(money(s.designsSpent, currency), `Into ${s.designsFunded} new design${s.designsFunded === 1 ? '' : 's'}`),
    tile(money(s.wardrobeSpent, currency), `Into ${s.wardrobePieces} piece${s.wardrobePieces === 1 ? '' : 's'} for Leya`),
  ].join('');
}

/** HTML for the recent-entries list, or the honest empty state. */
export function entriesHTML(s, currency = 'USD') {
  if (s.empty) {
    return '<p class="muted" data-st-empty>No sales yet. The ledger starts at zero and gains a line with every order, every new design and every piece made for Leya.</p>';
  }
  const rows = s.recent.map((e) => `<tr><td>${esc(e.date)}</td><td>${esc(Object.hasOwn(KIND_LABEL, e.kind) ? KIND_LABEL[e.kind] : e.kind)}</td><td>${esc(e.label)}</td><td class="num">${esc(money(e.amount, currency))}</td></tr>`).join('');
  const held = s.held > 0 ? `<p class="muted">${esc(money(s.held, currency))} is held for the next design or wardrobe piece.</p>` : '';
  return `<div class="table-wrap"><table class="table"><thead><tr><th scope="col">Date</th><th scope="col">What</th><th scope="col">Detail</th><th scope="col" class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table></div>${held}`;
}

/** "189 clothing designs and 138 jewelry designs" from a loaded catalogue. */
export function librarySentence(cat) {
  const a = cat && Array.isArray(cat.apparel) ? cat.apparel.length : 0;
  const j = cat && Array.isArray(cat.jewelry) ? cat.jewelry.length : 0;
  if (!a && !j) return null;
  const part = (n, what) => `${n} ${what} design${n === 1 ? '' : 's'}`;
  return [a ? part(a, 'clothing') : null, j ? part(j, 'jewelry') : null].filter(Boolean).join(' and ');
}

async function getJson(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

async function main(doc) {
  usage.count('story.view');
  const totals = doc.querySelector('[data-st-totals]');
  const list = doc.querySelector('[data-st-entries]');
  const split = doc.querySelector('[data-st-split]');
  const updated = doc.querySelector('[data-st-updated]');
  try {
    const ledger = await getJson('data/reinvest.json');
    const cur = ledger.currency || 'USD';
    const s = summarize(ledger);
    setHTML(totals, totalsHTML(s, cur));
    setHTML(list, entriesHTML(s, cur));
    const sentence = splitSentence(ledger.split);
    if (split && sentence) split.textContent = sentence;
    if (updated && ledger.updated) updated.textContent = `Ledger last updated ${ledger.updated}.`;
  } catch {
    if (list) list.textContent = 'The ledger could not be loaded just now. Try again later.';
  }
  try {
    const cat = loadCatalog(await getJson('data/catalog.json'));
    const lib = doc.querySelector('[data-st-library]');
    const sentence = librarySentence(cat);
    if (lib && sentence) lib.textContent = `The library holds ${sentence} so far.`;
  } catch { /* the sentence is optional */ }
  for (const a of doc.querySelectorAll('[data-st-cta]')) {
    a.addEventListener('click', () => usage.count(`story.cta.${a.dataset.stCta}`));
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => main(document));
  else main(document);
}
