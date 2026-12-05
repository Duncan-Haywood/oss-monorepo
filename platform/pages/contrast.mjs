// Loads every published page in a real browser and checks that its text can be
// read and its controls reached.
//
// Why this exists
// ---------------
// `check.mjs` proves the files are right, `journey.mjs` drives the hub deeply
// and `sweep.mjs` proves every tool still computes. All three can pass on a
// page whose numbers are invisible: a tool that calculates correctly and paints
// the answer in near-white on a near-white background is working software and a
// broken product, and nothing in this repository could tell the difference.
//
// It is not a hypothetical. Measured on the built site on 2026-08-28, before
// the pass that added this file:
//
//   - 104 WCAG AA contrast failures across 35 of 165 tool pages.
//   - Four calculators had a dark result panel with no link colour, so the
//     cross-links inside it fell back to the browser's default blue: 1.1:1,
//     invisible rather than merely faint. Those links are the SEO pages the
//     site is written to be found by.
//   - Five pages' comparison tables overflowed their sticky panel, painting the
//     last column of figures outside the panel's dark fill in the panel's own
//     near-white ink — 1.05:1, on the page's light background. The column
//     carried the answer.
//   - Six unit dropdowns had no accessible name at all.
//
// So: the same shape as `sweep.mjs`, deliberately shallow and total, but asking
// the other question. Every page, not just every tool — the SEO articles are
// most of what a search visitor lands on, and two of the defects above lived
// only there.
//
//   node platform/pages/build.mjs --out=platform/pages/dist
//   python3 -m http.server 8793 --directory platform/pages/dist &
//   node platform/pages/contrast.mjs
//
//   # or against production once the owner flip lands:
//   BASE_URL=https://marisstella.app node platform/pages/contrast.mjs
//
// **Check what is answering before you believe the result.** A server left
// running by an earlier build keeps the port and the run passes against the old
// tree without a word — the same trap `sweep.mjs` and `journey.mjs` document.
// One curl settles it:
//
//   curl -s http://localhost:8793/<slug>/ | grep -c 'the thing you just added'
//
// Not part of CI: it needs Playwright and axe-core, neither of which is a
// dependency of this repo. Run it before claiming a visual change is safe.
//
// PLAYWRIGHT and AXE override the module paths for a global install; CHROME_PATH
// reuses a Chromium already on the machine rather than downloading a second one.
// The scanned page set comes from the built artifact rather than from the hub,
// because the hub lists tools and this checks pages.

import { loadPlaywright } from './load-playwright.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { onlySlugs, keepPagePath, describeFilter, requireNonEmpty } from './only-slugs.mjs';

// Playwright ships CommonJS, so a PLAYWRIGHT naming its entry *file* resolves
// the exports under `.default` while a bare specifier gives them directly.
// Accept either — the same fix sweep.mjs carries, for the same reason.
const playwright = await loadPlaywright();
const chromium = playwright?.chromium;
if (!chromium) {
  console.error('Could not load Playwright. Set PLAYWRIGHT to its entry point, ' +
    'e.g. PLAYWRIGHT=./node_modules/playwright/index.js');
  process.exit(2);
}

const require = createRequire(import.meta.url);
let axeSource;
try {
  axeSource = await fs.readFile(process.env.AXE || require.resolve('axe-core/axe.min.js'), 'utf8');
} catch {
  console.error('Could not load axe-core. Install it (npm i axe-core) or set AXE ' +
    'to its axe.min.js, e.g. AXE=./node_modules/axe-core/axe.min.js');
  process.exit(2);
}

const BASE = (process.env.BASE_URL || 'http://localhost:8793').replace(/\/$/, '');
const DIST = process.env.DIST || path.join(path.dirname(new URL(import.meta.url).pathname), 'dist');
const chromePath = process.env.CHROME_PATH || process.env.CHROMIUM_PATH;
const LAUNCH = chromePath ? { executablePath: chromePath } : {};

// Read once, at module scope, so every code path in this file sees the same
// filter. `null` means "no filter"; see only-slugs.mjs for why that is kept
// distinct from an empty set.
const only = onlySlugs();

// The WCAG 2.1 A and AA tags. Deliberately not axe's full "best-practice" set:
// this gate has to stay at zero to be worth anything, and a gate that flags a
// missing landmark on 440 hand-written pages is a gate somebody turns off.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

// Two widths, because two of the defects this file was written for existed at
// exactly one of them. The overflowing comparison table is a *desktop* bug —
// the sticky panel is narrow on a wide screen, and the page's own media query
// already handles the phone. Sweeping only a phone viewport, as sweep.mjs
// rightly does for whether a tool computes, would have found none of it.
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'phone', width: 390, height: 844 },
];

// Both colour schemes, because most pages carry a `prefers-color-scheme: dark`
// palette and until 2026-11-11 nothing measured it: the /writing/ topic chip
// painted white on #86a8ff (2.31:1) for every dark-mode reader. COLOR_SCHEMES
// narrows it (`COLOR_SCHEMES=dark`). Reduced motion is emulated so a fade-in
// is read at its final colour: without it the hub's post list measured 3.01:1
// mid-animation against a settled 7:1.
const SCHEMES = (process.env.COLOR_SCHEMES || 'light,dark').split(',').map((s) => s.trim()).filter(Boolean);
for (const s of SCHEMES) {
  if (s !== 'light' && s !== 'dark') {
    console.error(`COLOR_SCHEMES takes light and/or dark, not ${JSON.stringify(s)}`);
    process.exit(2);
  }
}
const RUNS = SCHEMES.flatMap((scheme) => VIEWPORTS.map((v) => ({ ...v, scheme, name: `${v.name}/${scheme}` })));

/** Every built HTML page, relative to the artifact root. */
async function pagesUnder(dir, rel = '') {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const next = path.join(rel, entry.name);
    if (entry.isDirectory()) out.push(...await pagesUnder(path.join(dir, entry.name), next));
    else if (entry.name.endsWith('.html')) out.push(next);
  }
  return out;
}

let pages;
try {
  // 404 and offline are served by the host, not linked into a journey, and the
  // offline page is deliberately styled against a background it never gets in
  // a normal load.
  pages = (await pagesUnder(DIST))
    .filter((p) => !/(^|\/)(404|offline)\.html$/.test(p))
    .filter((p) => keepPagePath(p, only))
    .sort();
  if (only) console.log(describeFilter(only));
} catch (error) {
  console.error(`Could not read the built artifact at ${DIST}: ${error.message}`);
  console.error('Build it first: node platform/pages/build.mjs --out=platform/pages/dist');
  process.exit(2);
}

requireNonEmpty(pages, only, 'built pages');

// A sample, for a whole-site pass that would otherwise take hours: every Nth
// page of the sorted list, starting at SAMPLE_OFFSET (default 0), so a rerun
// with the same N and offset reads the same pages. SKIP_PREFIXES drops trees
// whose pages share one template (`writing/` is 3,000+ posts on one layout),
// so the sample is spent on pages that carry their own palette. Both are
// printed, so a sampled run never reads as a full one.
const sampleEvery = Number(process.env.SAMPLE_EVERY || 0);
const sampleOffset = Number(process.env.SAMPLE_OFFSET || 0);
const skipPrefixes = (process.env.SKIP_PREFIXES || '').split(',').map((s) => s.trim()).filter(Boolean);
if (skipPrefixes.length) {
  const before = pages.length;
  pages = pages.filter((p) => !skipPrefixes.some((prefix) => p.startsWith(prefix)));
  console.log(`SKIP_PREFIXES=${skipPrefixes.join(',')}: ${before} -> ${pages.length} pages`);
}
if (sampleEvery > 1) {
  const before = pages.length;
  pages = pages.filter((_, i) => i % sampleEvery === sampleOffset % sampleEvery);
  console.log(`SAMPLED: every ${sampleEvery}th page from offset ${sampleOffset}: ${pages.length} of ${before}`);
}
requireNonEmpty(pages, only, 'built pages');


// One axe pass, with the sticky-panel re-measure. Returns axe's result with
// the colour findings that passed once unstuck already removed.
async function measure(page) {
  await page.addScriptTag({ content: axeSource });
  const result = await page.evaluate(
    async (tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }),
    TAGS,
  );
  // axe reads a sticky result panel's text against the page behind it, not
  // the panel's own fill: measured 2026-11-14 on a 1-in-25 sample, 64 of 66
  // colour findings were near-white ink on the page background at
  // 1.01-1.07:1 (holiday-light, spray-foam, countertop, cabinet bid
  // calculators; two fee guides), every one legible in a screenshot of the
  // dark panel. So when colour findings sit inside a sticky or scrolling
  // panel, lay those panels out as ordinary blocks (no colour changes) and
  // measure once more. A node is kept only if it fails both times, and the
  // number dropped is printed, so a real failure is never hidden and a
  // dismissal is never silent.
  const contrastHit = result.violations.find((v) => v.id === 'color-contrast');
  if (contrastHit) {
    const unstuck = await page.evaluate(() => {
      let n = 0;
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        const sticky = cs.position === 'sticky' || cs.position === 'fixed';
        const scrolls = /auto|scroll/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
        if (!sticky && !scrolls) continue;
        el.style.setProperty('position', 'static', 'important');
        if (scrolls) {
          el.style.setProperty('max-height', 'none', 'important');
          el.style.setProperty('height', 'auto', 'important');
        }
        n++;
      }
      return n;
    });
    if (unstuck) {
      const again = await page.evaluate(
        async () => window.axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } }),
      );
      const still = new Set((again.violations[0]?.nodes || []).map((node) => node.target.join(' ')));
      const before = contrastHit.nodes.length;
      contrastHit.nodes = contrastHit.nodes.filter((node) => still.has(node.target.join(' ')));
      dismissed += before - contrastHit.nodes.length;
    }
  }
  return result;
}

function push(into, result, where, label) {
  for (const violation of result.violations) {
    for (const node of violation.nodes) {
      into.push({
        page: where,
        viewport: label,
        rule: violation.id,
        impact: violation.impact,
        help: violation.help,
        why: (node.any?.[0]?.message || node.all?.[0]?.message || '').replace(/\s+/g, ' '),
        html: node.html.replace(/\s+/g, ' ').slice(0, 140),
        target: node.target.join(' '),
      });
    }
  }
}

// CLICK is a comma-separated list of selectors (`CLICK='#load-ok'`). Each one
// present and visible on a page is clicked once, then the page settles. Pages
// without any of them are measured only as they load, as before.
const CLICKS = (process.env.CLICK || '').split(',').map((s) => s.trim()).filter(Boolean);
let clicked = 0;
async function pressAll(page) {
  const pressed = [];
  for (const selector of CLICKS) {
    const target = page.locator(selector).first();
    if (!(await target.count()) || !(await target.isVisible())) continue;
    await target.click({ timeout: 5000 });
    pressed.push(selector);
  }
  if (pressed.length) {
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  return pressed;
}

// How many pages are measured at once. Each worker owns one tab (and so one
// browser context) per viewport/scheme run, takes the next page from a shared
// cursor, and files its findings under that page's slot; the slots are read
// back in run-then-page order, so the report and JSON_OUT list findings in the
// same order a one-tab run does. One tab measured 0.27 s per page-run on
// 2026-12-05 with the node process mostly idle (it waits on Chromium), so the
// whole site (~15,000 pages x 4 runs) took about 4.5 h one at a time and every
// nightly hit the harness's 45-minute timeout having reported nothing.
// docs/history/contrast-check-perf-2026-12-05.md has the readings.
// Four by default: on a 4-core box 4 tabs and 8 measured the same (25 s for
// 200 page-runs either way), and fewer tabs hold less renderer memory.
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY) || Math.min(4, os.availableParallelism()));

// SHARD=i/k measures the i-th of k interleaved slices of the page list
// (1-based), so k jobs together read every page exactly once. Unlike
// SAMPLE_EVERY it is not a sample: the nightly runs all k slices, and each
// prints which slice it is.
const shardSpec = process.env.SHARD || '';
if (shardSpec) {
  const m = /^(\d+)\/(\d+)$/.exec(shardSpec);
  const [i, k] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
  if (!m || k < 1 || i < 1 || i > k) {
    console.error(`SHARD takes i/k with 1 <= i <= k, not ${JSON.stringify(shardSpec)}`);
    process.exit(2);
  }
  const before = pages.length;
  pages = pages.filter((_, n) => n % k === i - 1);
  console.log(`SHARD ${i}/${k}: ${pages.length} of ${before} pages (the other slices run in their own jobs)`);
  requireNonEmpty(pages, only, 'built pages');
}

console.log(`Checking ${pages.length} pages at ${BASE}, ${RUNS.map((v) => v.name).join(', ')}, ${CONCURRENCY} at a time\n`);

const browser = await chromium.launch(LAUNCH);
// slots[run][page]: the findings for one page in one viewport/scheme run.
const slots = RUNS.map(() => pages.map(() => []));
let checked = 0;
// Colour findings dropped because they passed once their sticky panel was
// laid out statically (see the re-measure below); printed in the summary.
let dismissed = 0;

async function checkOne(page, relative, viewport, into) {
  const url = `${BASE}/${relative}`;
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    // axe takes a page whose <html> and <body> are both transparent to be on
    // white. In dark mode a page that declares `color-scheme: light dark`
    // and paints no background sits on the browser's dark canvas instead, so
    // its light text read as 2:1 failures it does not have (2026-11-13: 140
    // such nodes on 14 checker pages, every one legible in a screenshot).
    // Paint the canvas colour the reader actually sees, then measure.
    await page.evaluate(() => {
      const clear = (el) => /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(el).backgroundColor);
      if (!document.body || !clear(document.documentElement) || !clear(document.body)) return;
      const probe = document.createElement('div');
      probe.style.background = 'Canvas';
      document.documentElement.appendChild(probe);
      const canvas = getComputedStyle(probe).backgroundColor;
      probe.remove();
      document.documentElement.style.backgroundColor = canvas;
    });
    const result = await measure(page);
    push(into, result, relative, viewport.name);
    // CLICK: press the named buttons that exist on this page (in order),
    // then measure again, so result panels that only appear after a click
    // are read too. Findings already seen before the click are not repeated.
    const pressed = await pressAll(page);
    if (pressed.length) {
      clicked++;
      const seen = new Set(result.violations.flatMap((v) => v.nodes.map((n) => `${v.id} ${n.target.join(' ')}`)));
      const after = await measure(page);
      for (const v of after.violations) v.nodes = v.nodes.filter((n) => !seen.has(`${v.id} ${n.target.join(' ')}`));
      push(into, after, relative, `${viewport.name}+click(${pressed.join(',')})`);
    }
  } catch (error) {
    into.push({
      page: relative, viewport: viewport.name, rule: 'load-failed', impact: 'critical',
      help: 'The page did not load', why: error.message.slice(0, 160), html: '', target: '',
    });
  }
  checked++;
  if (checked % 100 === 0) console.log(`  ...${checked}/${pages.length * RUNS.length}`);
}

// A page that fails to load is measured once more, in a fresh tab. Two kinds
// of failure made this necessary, both on a full-size shard (2,494 pages x 4
// runs) on 2026-12-05. A renderer that crashes fails every later goto in its
// tab with "Page crashed": 753 of 9,976 page-runs were lost that way, after a
// few crashes. And 265 writing/ pages timed out or had their navigation
// interrupted in one run, then all loaded cleanly when re-run alone, at 1 tab
// and at 4. The one-tab loop before this had both weaknesses (one crash lost
// the rest of the run). A page that fails in its fresh tab too is still
// reported as load-failed, and the number of retries is printed.
let recovered = 0;

for (const [r, viewport] of RUNS.entries()) {
  let next = 0;
  const open = () => browser.newPage({
    viewport: { width: viewport.width, height: viewport.height },
    colorScheme: viewport.scheme,
    reducedMotion: 'reduce',
  });
  const worker = async () => {
    let page = await open();
    while (next < pages.length) {
      const n = next++;
      await checkOne(page, pages[n], viewport, slots[r][n]);
      const last = slots[r][n].at(-1);
      if (last?.rule === 'load-failed') {
        await page.close().catch(() => {});
        page = await open();
        slots[r][n].length = 0;
        checked--;
        recovered++;
        await checkOne(page, pages[n], viewport, slots[r][n]);
      }
    }
    await page.close().catch(() => {});
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pages.length) }, worker));
}
await browser.close();
const findings = slots.flat(2);

// JSON_OUT writes every finding, so a sweep's families can be counted and
// diffed without re-parsing the grouped text below.
if (process.env.JSON_OUT) {
  await fs.writeFile(process.env.JSON_OUT, JSON.stringify({ pages: pages.length, runs: RUNS.map((r) => r.name), dismissed, findings }, null, 1));
}

const dismissedLine = dismissed
  ? `${dismissed} colour finding(s) inside sticky or scrolling panels passed when re-measured and are not counted.`
  : '';
if (dismissedLine) console.log(`\n${dismissedLine}`);
if (recovered) console.log(`${recovered} page-run(s) failed to load and were measured once more in a fresh tab.`);
if (CLICKS.length) console.log(`CLICK=${CLICKS.join(',')}: pressed on ${clicked} page run(s), each measured again after the click.`);

if (findings.length === 0) {
  console.log(`\n${pages.length} pages, ${RUNS.length} viewport/scheme runs: no WCAG A/AA violations.`);
  process.exit(0);
}

// Grouped by rule, then by the exact colour pair or element shape, because the
// failures here arrive in families: one venture's accent token reused across
// twelve pages is one fix, and a list of twelve identical lines hides that.
const byRule = new Map();
for (const f of findings) {
  if (!byRule.has(f.rule)) byRule.set(f.rule, []);
  byRule.get(f.rule).push(f);
}

console.log('');
for (const [rule, group] of [...byRule].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`## ${rule}  [${group[0].impact}]  ${group.length} node(s) on ` +
    `${new Set(group.map((f) => f.page)).size} page(s)`);
  console.log(`   ${group[0].help}`);
  const shapes = new Map();
  for (const f of group) {
    const key = f.why || f.html;
    if (!shapes.has(key)) shapes.set(key, { n: 0, pages: new Set(), html: f.html, viewports: new Set() });
    const s = shapes.get(key);
    s.n++; s.pages.add(f.page); s.viewports.add(f.viewport);
  }
  for (const [why, s] of [...shapes].sort((a, b) => b[1].n - a[1].n).slice(0, 12)) {
    console.log(`\n   ${s.n}x  ${why}`);
    console.log(`       ${[...s.viewports].join('+')} · ${[...s.pages].slice(0, 4).join(', ')}` +
      `${s.pages.size > 4 ? ` (+${s.pages.size - 4} more)` : ''}`);
    console.log(`       ${s.html}`);
  }
  console.log('');
}

console.log(`${findings.length} violation(s) across ${new Set(findings.map((f) => f.page)).size} page(s).`);
process.exit(1);
