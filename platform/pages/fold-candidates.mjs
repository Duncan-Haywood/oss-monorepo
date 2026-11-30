#!/usr/bin/env node
/**
 * Which posts to fold together next: thin live posts, per product, bets first.
 *
 *   node platform/pages/fold-candidates.mjs                 # products ranked: bet front doors first
 *   node platform/pages/fold-candidates.mjs wall-framing-takeoff   # that product's fold groups
 *   node platform/pages/fold-candidates.mjs --bet payapps   # every product that is a front door to bet payapps
 *   node platform/pages/fold-candidates.mjs --json ...      # the same, as JSON
 *   node platform/pages/fold-candidates.mjs --words 400 ... # thin means under 400 words (default 500)
 *
 * Why: the owner asked for consolidated posts (2026-11-24: "consolidating blog
 * posts to keep seo better"), and `folded_into:` (writing.mjs) retires a thin
 * post into the page that carries its content. But nothing listed which posts
 * were thin and unfolded: a fold run on 2026-11-29 grepped 505 tagged posts by
 * hand to find them (its record's doc_friction). This lists them from the same
 * loader the site uses, so a folded post never shows up again.
 *
 * A post is thin under --words (default 500; the live corpus's median is about
 * 470). Within a product, thin posts are grouped by each tag they share beyond
 * the product's own slug (`testing`, `performance`, ...), largest group first,
 * since posts on one theme fold into one page. The suggested target is the
 * longest live post of the product carrying that tag (extend it, then point the
 * others' `folded_into: writing/<its-slug>/` at it); with none, write one post
 * that gathers the theme and fold the rest into it.
 * The target is the long post whose title shares the most topic words (or a
 * second specific tag) with the group; when none does, the target is a new post
 * and the longest tagged one is named as a fallback to read first.
 * The grouping is a start, not a verdict: read the posts, keep any with facts
 * nowhere else, and move those facts into the target before folding.
 *
 * Bets come from portfolio/monetization/verticals.json: a product whose
 * `front_door_for` names a bet, or a bet's own venture directory.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPosts } from './writing.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Tags that say what kind of post it is, not what it is about: grouping on
// them would put a fuzz-test note beside a pricing page.
const GENERIC = new Set(['ventures', 'tools', 'web', 'notes', 'for-customers', 'ai-agents', 'agents', 'automation', 'construction', 'manufacturing', 'small-business']);

/** venture slug -> bet slug, from verticals.json (front doors) plus each bet's own directory. */
export function betOf(root = ROOT) {
  const file = path.join(root, 'portfolio/monetization/verticals.json');
  const map = new Map();
  if (!existsSync(file)) return { map, rank: new Map() };
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const rank = new Map(Object.entries(data.bets || {}).map(([k, v]) => [k, v.rank]));
  for (const v of data.ventures || []) if (v.front_door_for) map.set(v.venture, v.front_door_for);
  for (const bet of rank.keys()) if (!map.has(bet)) map.set(bet, bet);
  return { map, rank };
}

// Words that carry no topic in a post title.
const STOP = new Set(['that', 'this', 'with', 'from', 'into', 'what', 'when', 'which', 'your', 'have', 'every', 'each', 'does', 'only', 'more', 'than', 'they', 'them', 'their', 'there', 'about', 'after', 'before', 'without', 'now', 'needs', 'need', 'nobody', 'says', 'one', 'two', 'three', 'four', 'five', 'page', 'pages', 'post', 'posts', 'tool', 'tools', 'test', 'tests', 'check', 'checks', 'checked', 'counting', 'count', 'calculator', 'how', 'way', 'same', 'other', 'first', 'last', 'also', 'still', 'just', 'over', 'under', 'where', 'why', 'some', 'most', 'make', 'made', 'gets', 'shows', 'show']);

/** A title's topic words: four letters or more, not stop words or the product's own name, crude singular. */
export function topicWords(title, project = '') {
  const own = new Set(project.split('-'));
  return new Set(String(title).toLowerCase().split(/[^a-z]+/)
    .map((w) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    .filter((w) => w.length >= 4 && !STOP.has(w) && !own.has(w)));
}

/** How many of the group's posts share a topic word or a second specific tag with `host`. */
export function topicMatch(host, list, project, generic = GENERIC) {
  const hw = topicWords(host.title, project);
  const ht = new Set(host.tags.filter((t) => t !== project && !generic.has(t)));
  return list.filter((p) => [...topicWords(p.title, project)].some((w) => hw.has(w))
    || p.tags.filter((t) => ht.has(t)).length >= 2).length;
}

/** Thin posts of one product grouped by shared tag, largest group first; a post sits in its largest group only. */
export function foldGroups(posts, project, words = 500) {
  // A post filed under another topic (testing, a customer post) has no `project`
  // but still carries the product's tag: 2026-11-30, wall-framing-takeoff's
  // bid-leveling notes were missed this way and found by grepping titles.
  const mine = posts.filter((p) => p.project === project || p.tags.includes(project));
  const thin = mine.filter((p) => p.words < words);
  const byTag = new Map();
  for (const p of thin) {
    for (const t of p.tags) {
      if (t === project || GENERIC.has(t)) continue;
      if (!byTag.has(t)) byTag.set(t, []);
      byTag.get(t).push(p);
    }
  }
  const order = [...byTag.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const placed = new Set();
  const groups = [];
  for (const [tag, list] of order) {
    const left = list.filter((p) => !placed.has(p.slug));
    if (left.length < 2) continue;
    left.forEach((p) => placed.add(p.slug));
    // The host is the long post that shares the most topic with the group, not just
    // the longest one carrying the tag: a shared broad tag (`estimating`, `framing`)
    // sent door and window schedule notes to a roof takeoff post and wall-framing
    // notes to a stair post (fold runs, 2026-11-30 doc_friction). With no long post
    // on the topic, the longest is offered as a fallback the reader must check.
    const hosts = mine.filter((p) => p.tags.includes(tag) && p.words >= words)
      .map((p) => ({ p, match: topicMatch(p, left, project) }))
      .sort((a, b) => b.match - a.match || b.p.words - a.p.words);
    const best = hosts[0];
    const host = best && best.match > 0 ? best.p : null;
    groups.push({
      tag,
      // No long post on the theme: write one that gathers them, then fold the rest into it.
      target: host ? `writing/${host.slug}/` : `writing/<new ${project} ${tag} post>/`,
      targetTitle: host ? `${host.title}; topic shared with ${best.match} of ${left.length}`
        : best ? `none on this topic; the longest sharing only the tag is writing/${best.p.slug}/ (${best.p.title}): read it before folding there, else write the consolidated post first`
          : 'none long enough yet: write the consolidated post first',
      posts: left.sort((a, b) => a.words - b.words).map(({ slug, source, words: w, title }) => ({ slug, source, words: w, title })),
    });
  }
  const loose = thin.filter((p) => !placed.has(p.slug)).map(({ slug, source, words: w, title }) => ({ slug, source, words: w, title }));
  return { live: mine.length, thin: thin.length, groups, loose };
}

/** Products with thin posts, bets first (by bet rank), then by thin count. */
export function summary(posts, bets, words = 500) {
  const by = new Map();
  const known = new Set(posts.map((p) => p.project).filter(Boolean));
  for (const p of posts) {
    // No project (another topic): count it under the first product it is tagged with.
    const project = p.project || p.tags.find((t) => known.has(t));
    if (!project) continue;
    const row = by.get(project) || { project, live: 0, thin: 0 };
    row.live++;
    if (p.words < words) row.thin++;
    by.set(project, row);
  }
  const rows = [...by.values()].filter((r) => r.thin > 1).map((r) => ({ ...r, bet: bets.map.get(r.project) || null }));
  const r = (row) => (row.bet ? bets.rank.get(row.bet) ?? 99 : 1e9);
  return rows.sort((a, b) => r(a) - r(b) || b.thin - a.thin || a.project.localeCompare(b.project));
}

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    // The usage is the file's header; a run had to read the argv parsing to find it (2026-11-30).
    const head = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0];
    return console.log(head.split('\n').slice(2).map((l) => l.replace(/^ \* ?/, '')).join('\n').trim());
  }
  const json = argv.includes('--json');
  const wi = argv.indexOf('--words');
  const words = wi >= 0 ? Number(argv[wi + 1]) : 500;
  const bi = argv.indexOf('--bet');
  const bet = bi >= 0 ? argv[bi + 1] : null;
  const skip = new Set([wi, bi].filter((i) => i >= 0).flatMap((i) => [i, i + 1]));
  const projects = argv.filter((a, i) => !a.startsWith('--') && !skip.has(i));
  if (!Number.isFinite(words) || words <= 0) throw new Error('--words takes a positive number');
  const posts = loadPosts(ROOT);
  const bets = betOf(ROOT);
  if (bet) projects.push(...summary(posts, bets, words).filter((r) => r.bet === bet).map((r) => r.project));
  if (!projects.length) {
    const rows = summary(posts, bets, words);
    if (json) return console.log(JSON.stringify(rows, null, 2));
    const unowned = posts.filter((p) => !p.project && !p.tags.some((t) => rows.some((r) => r.project === t))).length;
    console.log(`${posts.length} live posts; under ${words} words is thin. Products with 2+ thin posts, bet front doors first:`);
    for (const row of rows.slice(0, 40)) {
      console.log(`  ${row.project}: ${row.thin} thin of ${row.live}${row.bet ? ` (bet ${bets.rank.get(row.bet)}: ${row.bet})` : ''}`);
    }
    if (rows.length > 40) console.log(`  ... ${rows.length - 40} more (--json lists all)`);
    console.log(`${unowned} live posts carry no product tag and are not listed.`);
    console.log('Next: node platform/pages/fold-candidates.mjs <product> for its fold groups.');
    return;
  }
  const out = projects.map((p) => ({ project: p, bet: bets.map.get(p) || null, ...foldGroups(posts, p, words) }));
  if (json) return console.log(JSON.stringify(out, null, 2));
  for (const o of out) {
    console.log(`${o.project}: ${o.thin} thin of ${o.live} live posts${o.bet ? ` (front door to bet ${o.bet})` : ''}`);
    for (const g of o.groups) {
      console.log(`  [${g.tag}] ${g.posts.length} posts -> fold into ${g.target} (${g.targetTitle})`);
      // The exact line to add: the slug drops the file's date prefix, an easy one to get wrong.
      if (!g.target.includes('<')) console.log(`    add to each: folded_into: ${g.target}`);
      for (const p of g.posts) console.log(`      ${p.words}w ${p.source}: ${p.title}`);
    }
    if (o.loose.length) console.log(`  ungrouped thin posts: ${o.loose.length} (${o.loose.slice(0, 5).map((p) => p.slug).join(', ')}${o.loose.length > 5 ? ', ...' : ''})`);
  }
  console.log('Fold: move any fact found nowhere else into the target, then add `folded_into: <target>` to each post (writing.mjs).');
  console.log('A post slug is its file name without the date prefix; an extended target still needs description <= 160 and seo_title <= 70 characters.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
