// Page views per paid bet: does anyone reach the products the runs build front doors for?
//
//   node platform/counter/bet-traffic.mjs [--days 14] [--top 3] [--json]
//
// Every bet has three doors, each counted by a different meter:
//   - free tools that lead to it (`front_door_for` in portfolio/monetization/verticals.json),
//     counted by the first-party beacon in site-visits.json, keyed by tool slug;
//   - its marketing site on marisstella.app (`/payapps/`, `/seller-books/`...), and
//   - its app subdomain (`payapps.marisstella.app`...),
//   both counted only by Cloudflare Web Analytics (the `rum` section of
//   cloudflare-analytics.json), since those pages carry no first-party beacon.
// Both files are read from the `usage-data` branch merged with main's copy (usage-data.mjs).
//
// Why (explore run, 2026-12-01): runs had shipped about 80 Seller Books guide pages and dozens of
// PayApps ones as "front-door" work, while Web Analytics showed none of those paths in 15 days and
// Google sending about one visit a day to the whole domain. No report put those two facts side by
// side, so the next hundred runs kept choosing front-door pages by guess. Counts are page loads,
// not people; a path no meter sees is unmeasured, not zero (portfolio/usage/README.md).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDays, splitDay } from './engagement-report.mjs';
import { choose, fetchBranch, readBranchFile } from './usage-data.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

/**
 * Where each bet's marketing site and app are served. Keys match `front_doors_by_bet` in
 * verticals.json. A path matches itself and everything under it.
 */
export const BET_SITES = Object.freeze({
  payapps: { label: '#1 PayApps', paths: ['/payapps/'], hosts: ['payapps.marisstella.app'] },
  'jobshop-quote': { label: '#2 Job shop quote', paths: ['/jobshop/'], hosts: ['jobshop-quote.marisstella.app'] },
  einvoice: { label: '#3 E-invoice', paths: ['/einvoice-preflight/'], hosts: [] },
  cmmc: { label: '#4 CMMC', paths: ['/cmmc/'], hosts: ['cmmc.marisstella.app'] },
  'seller-books': { label: '#5 Seller Books', paths: ['/seller-books/'], hosts: ['seller-books.marisstella.app'] },
  'residential-takeoff': { label: '#6 Residential takeoff', paths: ['/residential-takeoff/'], hosts: [] },
  grants: { label: '#7 Grants', paths: [], hosts: [] },
});
export const MAIN_HOST = 'marisstella.app';
// Referring-site classes (core.mjs SOURCE_LABELS) that are a search engine or an answer engine.
export const SEARCH = Object.freeze(['google', 'bing', 'duckduckgo', 'yahoo', 'ecosia', 'brave', 'kagi', 'yandex',
  'baidu', 'startpage', 'chatgpt', 'perplexity', 'claude', 'copilot', 'gemini']);

const add = (o, k, n) => { o[k] = (o[k] || 0) + n; };
const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
const ranked = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const searchOf = (sources = {}) => SEARCH.reduce((n, s) => n + (Number.isInteger(sources[s]) ? sources[s] : 0), 0);

/** `/payapps/` matches `/payapps`, `/payapps/` and `/payapps/pricing`, not `/payapps-x`. */
export function pathMatches(p, prefix) {
  const bare = prefix.replace(/\/$/, '');
  return p === bare || p.startsWith(`${bare}/`);
}

/** The venture slug a site-visits page key belongs to: its first path segment. */
export const ventureOf = (key) => key.split('/')[0];

/** The `days` UTC days ending on `to`, oldest first. */
export function windowOf(to, days) {
  return Array.from({ length: days }, (_, i) => addDays(to, i - days + 1));
}

/**
 * The report. `visits` and `rum` are the `days` objects of site-visits.json and
 * cloudflare-analytics.json; `ventures` is verticals.json's `ventures` list. The window is the
 * `days` days ending on the newest day either file holds (or `to`).
 */
export function betTraffic({ visits = {}, rum = {}, ventures = [], days = 14, to, sites = BET_SITES } = {}) {
  const newest = [...Object.keys(visits), ...Object.keys(rum).filter((d) => rum[d]?.rum)].sort().at(-1);
  const end = to || newest;
  if (!end) return { from: null, to: null, days, visitDays: 0, rumDays: 0, bets: [], sitewide: null };
  const window = windowOf(end, days);
  const doorOf = {};
  for (const v of ventures) if (v && v.front_door_for && v.venture) doorOf[v.venture] = v.front_door_for;

  const bets = Object.fromEntries(Object.entries(sites).map(([bet, s]) => [bet, {
    bet, label: s.label, tools: 0, toolLoads: 0, toolsLoaded: 0, topTools: [], siteViews: 0, sitePages: [],
    appViews: 0, appVisits: 0, appSearch: 0,
  }]));
  for (const bet of Object.values(doorOf)) if (bets[bet]) bets[bet].tools += 1;

  const toolLoads = {};
  const sitewide = { loads: 0, search: 0, searchFirstHalf: 0, searchSecondHalf: 0, rumViews: 0, rumSearch: 0, rumMainSearch: 0 };
  let visitDays = 0;
  let rumDays = 0;
  window.forEach((day, i) => {
    const firstHalf = i < Math.floor(days / 2);
    if (visits[day]) {
      visitDays += 1;
      const s = splitDay(visits[day]);
      sitewide.loads += sum(s.pages);
      const searched = searchOf(s.sources);
      sitewide.search += searched;
      sitewide[firstHalf ? 'searchFirstHalf' : 'searchSecondHalf'] += searched;
      for (const [key, n] of Object.entries(s.pages)) {
        const bet = doorOf[ventureOf(key)];
        if (bet && bets[bet]) add(toolLoads, `${bet}\t${ventureOf(key)}`, n);
      }
    }
    const r = rum[day]?.rum;
    if (r && r.hosts) {
      rumDays += 1;
      for (const [host, h] of Object.entries(r.hosts)) {
        if (!h) continue;
        sitewide.rumViews += Number.isInteger(h.page_views) ? h.page_views : 0;
        const searched = searchOf(h.sources);
        sitewide.rumSearch += searched;
        if (host === MAIN_HOST) sitewide.rumMainSearch += searched;
        for (const [bet, s] of Object.entries(sites)) {
          const b = bets[bet];
          if (s.hosts.includes(host)) {
            b.appViews += h.page_views || 0;
            b.appVisits += h.visits || 0;
            b.appSearch += searched;
          }
          if (host !== MAIN_HOST) continue;
          for (const [p, n] of Object.entries(h.pages || {})) {
            if (Number.isInteger(n) && s.paths.some((prefix) => pathMatches(p, prefix))) {
              b.siteViews += n;
              add(b._pages ||= {}, p, n);
            }
          }
        }
      }
    }
  });
  for (const [k, n] of Object.entries(toolLoads)) {
    const [bet, slug] = k.split('\t');
    const b = bets[bet];
    b.toolLoads += n;
    b.toolsLoaded += 1;
    b.topTools.push([slug, n]);
  }
  for (const b of Object.values(bets)) {
    b.topTools.sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
    b.sitePages = ranked(b._pages || {});
    delete b._pages;
  }
  return { from: window[0], to: end, days, visitDays, rumDays, bets: Object.values(bets), sitewide };
}

/** Plain-text table for a terminal or a run record's notes. */
export function renderText(r, { top = 3 } = {}) {
  if (!r.to) return 'No usage days to read.';
  const pad = (s, n) => String(s).padStart(n);
  const lines = [
    `Page views per paid bet, ${r.from}..${r.to} (${r.days} days; first-party beacon on ${r.visitDays} of them, Web Analytics on ${r.rumDays}).`,
    'Page loads, not people. "tools/loaded/loads": free tools verticals.json marks as the bet\'s front door, how many',
    'were loaded and their loads. That mark is a vertical match, not a link to the product, so read it as an upper bound.',
    '"site": its marketing pages on marisstella.app; "app": its app subdomain (both Web Analytics only).',
    '',
    `${'bet'.padEnd(24)} ${pad('tools', 5)} ${pad('loaded', 6)} ${pad('loads', 6)} ${pad('site', 5)} ${pad('app', 5)} ${pad('app from search', 15)}`,
  ];
  for (const b of r.bets) {
    lines.push(`${b.label.padEnd(24)} ${pad(b.tools, 5)} ${pad(b.toolsLoaded, 6)} ${pad(b.toolLoads, 6)} ${pad(b.siteViews, 5)} ${pad(b.appViews, 5)} ${pad(b.appSearch, 15)}`);
  }
  lines.push('');
  for (const b of r.bets) {
    const bits = [];
    if (b.topTools.length) bits.push(`tools ${b.topTools.slice(0, top).map(([s, n]) => `${s} ${n}`).join(', ')}`);
    if (b.sitePages.length) bits.push(`site ${b.sitePages.slice(0, top).map(([p, n]) => `${p} ${n}`).join(', ')}`);
    if (bits.length) lines.push(`${b.label}: ${bits.join('; ')}`);
  }
  const s = r.sitewide;
  const half = Math.floor(r.days / 2);
  lines.push('',
    `Whole site: ${s.loads} page loads (beacon), ${s.search} from a search or answer engine `
    + `(${s.searchFirstHalf} in the first ${half} days, ${s.searchSecondHalf} in the last ${r.days - half}); `
    + `${s.rumViews} page views (Web Analytics), ${s.rumSearch} from search.`,
    'The two meters overlap on marisstella.app\'s tool pages, so do not add them.');
  return lines.join('\n');
}

/**
 * A line saying the Web Analytics columns stopped updating, or null. The daily pull keeps the
 * days it already has when a later pull fails, so the table still fills and a "0" for the last
 * days reads like no visitors (2026-12-02: the pull answered 401 on every dataset and the report
 * kept printing 0 for the PayApps site with no hint). Reads `last_pull` from
 * cloudflare-analytics.json.
 */
export function pullWarning(doc) {
  const lp = doc?.last_pull;
  if (!lp) return null;
  const errors = lp.errors || [];
  const auth = errors.find((e) => /\b401\b|not active|Authentication error/.test(e));
  if (lp.days_pulled !== 0) return null;
  const rumDays = Object.keys(doc.days || {}).filter((d) => doc.days[d]?.rum).sort();
  const last = rumDays[rumDays.length - 1] || 'never';
  const why = auth ? `the token was refused (${auth.slice(0, 160)})` : `${errors.length} dataset error(s)`;
  return `warning: the Cloudflare pull on ${lp.on || '?'} got 0 days: ${why}. Web Analytics ("site", "app", "from search") `
    + `stops at ${last}; later days are missing, not zero.`;
}

function readLocal(name) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'portfolio', 'usage', name), 'utf8')); } catch { return null; }
}

function load(name, fetched) {
  const local = readLocal(name);
  return fetched ? choose(name, local, readBranchFile(name)) : local;
}

export function main(argv = process.argv.slice(2), { log = console.log, err = console.error, fetch = fetchBranch, read = load } = {}) {
  const opt = { days: 14, top: 3, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') opt.json = true;
    else if ((a === '--days' || a === '--top') && i + 1 < argv.length && /^[1-9]\d*$/.test(argv[i + 1])) opt[a.slice(2)] = Number(argv[++i]);
    else { err(`usage: node platform/counter/bet-traffic.mjs [--days N] [--top N] [--json] (${a} needs a value or is unknown)`); return 2; }
  }
  const fetched = fetch();
  if (!fetched) err('warning: reading main\'s copies only; they can trail the usage-data branch by days');
  const visits = read('site-visits.json', fetched)?.days || {};
  const cf = read('cloudflare-analytics.json', fetched);
  const rum = cf?.days || {};
  const stale = pullWarning(cf);
  if (stale) err(stale);
  let ventures = [];
  try {
    ventures = JSON.parse(fs.readFileSync(path.join(ROOT, 'portfolio', 'monetization', 'verticals.json'), 'utf8')).ventures || [];
  } catch { err('warning: no portfolio/monetization/verticals.json; free tools are not credited to any bet'); }
  const r = betTraffic({ visits, rum, ventures, days: opt.days });
  log(opt.json ? JSON.stringify(r, null, 1) : renderText(r, opt));
  return r.to ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
