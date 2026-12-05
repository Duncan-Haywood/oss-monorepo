// The product box under "For your business" posts (writing.mjs renderProductBox, business.mjs
// lineForTags): which posts get one, where it links, and that it claims nothing the products page
// does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PRODUCT_LINES, STATUS, lineForTags, softwareLines } from './business.mjs';
import { blogSignup, loadPosts, renderPost, renderProductBox } from './writing.mjs';

const byId = (id) => PRODUCT_LINES.find((l) => l.id === id);

function postsWith(files) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'product-box-'));
  mkdirSync(path.join(root, 'docs/posts'), { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(root, 'docs/posts', name), text);
  return loadPosts(root);
}
const post = (title, date, tags) =>
  `---\ntitle: "${title}"\ndate: ${date}\ndescription: "About ${title}."\ntags: [${tags.join(', ')}]\n---\n\n# ${title}\n\nBody.\n`;

test('lineForTags: a line id, a free tool or a venture alias names the line; the post\'s first such tag wins', () => {
  assert.equal(lineForTags(['construction', 'payapps', 'for-customers']).id, 'contractor-billing');
  assert.equal(lineForTags(['pay-application-generator']).id, 'contractor-billing');
  assert.equal(lineForTags(['einvoice-preflight']).id, 'einvoice-fix');
  assert.equal(lineForTags(['cmmc', 'jobshop-quote']).id, 'cmmc-workspace');
  assert.equal(lineForTags(['jobshop-quote', 'cmmc']).id, 'jobshop-quoting');
  assert.equal(lineForTags(['for-customers', 'construction']), null);
  assert.equal(lineForTags([]), null);
});

test('no tag names two software lines, so the box never depends on line order', () => {
  const seen = new Map();
  for (const l of softwareLines()) {
    for (const t of new Set([l.id, ...l.tools, ...l.aliases])) {
      assert.ok(!seen.has(t), `${t} names both ${seen.get(t)} and ${l.id}`);
      seen.set(t, l.id);
    }
  }
});

test('an open app gets "Start free" with from=blog, keeping the bare signup flag', () => {
  assert.equal(blogSignup('https://payapps.marisstella.app/?signup&from=products'), 'https://payapps.marisstella.app/?signup&from=blog');
  assert.equal(blogSignup('https://cmmc.marisstella.app/signup?from=products'), 'https://cmmc.marisstella.app/signup?from=blog');
  const html = renderProductBox(byId('contractor-billing'), { toRoot: '../../' });
  assert.match(html, /href="https:\/\/payapps\.marisstella\.app\/\?signup&amp;from=blog"/);
  assert.match(html, />Start free in PayApps</);
  assert.match(html, new RegExp(STATUS['open-free'].note.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(html, /href="\.\.\/\.\.\/products\/#contractor-billing"/);
  assert.doesNotMatch(html, /\$\d|price|per month|\/mo\b/i, 'no price before checkout is open');
});

test('a line still being built offers its free tool and an early-access email, never a sign-up', () => {
  const html = renderProductBox(byId('einvoice-fix'), { toRoot: '../../' });
  assert.match(html, /href="\.\.\/\.\.\/einvoice-preflight\/"[^>]*>Try the free tool</);
  assert.match(html, /mailto:[^"]+Early%20access/);
  assert.doesNotMatch(html, /Start free/);
  assert.match(html, /In development/);
});

test('a live line opens on this site', () => {
  const html = renderProductBox(byId('grant-autopilot'), { toRoot: '../../' });
  assert.match(html, /href="\.\.\/\.\.\/grants\/"[^>]*>Open Grant Autopilot</);
});

test('every software line renders a box with a working action', () => {
  for (const l of softwareLines().filter((x) => x.status !== 'long-term')) {
    const html = renderProductBox(l);
    assert.match(html, /class="pb-go"/, l.id);
    assert.match(html, /<h2 id="pb-h">/, l.id);
  }
  assert.equal(renderProductBox(null), '');
});

test('the post page shows the box under a customer post only, after the article and before related posts', () => {
  const posts = postsWith({
    '2026-11-01-retainage.md': post('Retainage on a pay app', '2026-11-01', ['payapps', 'retainage', 'for-customers']),
    '2026-11-02-build.md': post('How the CI got faster', '2026-11-02', ['ci', 'payapps']),
    '2026-11-03-general.md': post('A general guide', '2026-11-03', ['for-customers', 'construction']),
  });
  const find = (slug) => posts.find((p) => p.slug.endsWith(slug));
  const customer = renderPost(find('retainage'), posts);
  assert.match(customer, /<\/article>\n<aside class="product-box"[\s\S]*?<\/aside>\n<section class="more"/);
  assert.match(customer, /Start free in PayApps/);
  // A post about how the thing was built is not filed for customers, so it gets no box.
  assert.doesNotMatch(renderPost(find('build'), posts), /product-box"/);
  // A customer post that names no product line gets none either, rather than a guess.
  assert.doesNotMatch(renderPost(find('general'), posts), /product-box"/);
});
