// Tests for store/faq.html: the FAQPage JSON-LD matches the visible questions
// and answers, the numbers agree with config.json and environments.json, and
// the copy keeps the ground rules in GOALS.md. Run: node --test store/faq.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const here = new URL('./', import.meta.url);
const html = readFileSync(new URL('faq.html', here), 'utf8');
const config = JSON.parse(readFileSync(new URL('config.json', here), 'utf8'));
const envs = JSON.parse(readFileSync(new URL('../apparel/environments.json', here), 'utf8'));

// Test-only text extraction from our own static page. &amp; is decoded last so
// "&amp;lt;" stays "&lt;"; tags are stripped until none are left.
const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' };
const decode = (s) => s.replace(/&(?:lt|gt|quot|#39|amp);/g, (e) => ENTITIES[e]);
const stripTags = (h) => { let prev; do { prev = h; h = h.replace(/<[^>]*>/g, ''); } while (h !== prev); return h; };
const text = (h) => decode(stripTags(h)).replace(/\s+/g, ' ').trim();

const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const faq = ldBlocks.find((b) => b['@type'] === 'FAQPage');
const visible = [...html.matchAll(/<details class="faq-item" id="(q\d+)">\s*<summary><h3>([\s\S]*?)<\/h3><\/summary>\s*<div class="faq-answer">([\s\S]*?)<\/div>\s*<\/details>/g)]
  .map((m) => ({ id: m[1], q: text(m[2]), a: text(m[3]) }));
const dropScripts = (h) => { let prev; do { prev = h; h = h.replace(/<script\b[\s\S]*?<\/script\b[^>]*>/gi, ''); } while (h !== prev); return h; };
const body = text(dropScripts(html.split('<body')[1]));

test('FAQPage JSON-LD with 15-20 questions', () => {
  assert.ok(faq, 'FAQPage block present');
  assert.equal(faq['@context'], 'https://schema.org');
  assert.ok(faq.mainEntity.length >= 15 && faq.mainEntity.length <= 20, `count ${faq.mainEntity.length}`);
  for (const q of faq.mainEntity) {
    assert.equal(q['@type'], 'Question');
    assert.equal(q.acceptedAnswer['@type'], 'Answer');
    assert.ok(q.name.endsWith('?'), q.name);
    assert.ok(q.acceptedAnswer.text.length > 60, q.name);
  }
});

test('JSON-LD matches the visible questions and answers, in order', () => {
  assert.equal(visible.length, faq.mainEntity.length);
  faq.mainEntity.forEach((q, i) => {
    assert.equal(visible[i].q, q.name);
    assert.equal(visible[i].a, q.acceptedAnswer.text);
  });
  assert.equal(new Set(visible.map((v) => v.q)).size, visible.length, 'no duplicate questions');
  assert.equal(new Set(visible.map((v) => v.id)).size, visible.length, 'unique anchors');
});

test('covers the required topics', () => {
  const all = faq.mainEntity.map((q) => `${q.name} ${q.acceptedAnswer.text}`).join(' ').toLowerCase();
  for (const t of ['cost', 'deposit', 'weeks', 'video call', 'in person', 'fabric', 'alteration', 'change of mind',
    'ai visualisation', 'localstorage', 'ring size', 'certification']) assert.ok(all.includes(t), t);
});

test('numbers agree with config.json and environments.json', () => {
  const pct = `${Math.round(config.depositPct * 100)}%`;
  assert.ok(body.includes(`deposit is ${pct}`), `deposit ${pct}`);
  const [lo, hi] = config.markupRange.map((m) => Math.round(m * 100));
  assert.ok(body.includes(`${lo}–${hi}%`), 'markup range');
  for (const e of Object.values(envs.environments)) {
    const [a, b] = e.lead_time_weeks;
    assert.ok(body.includes(`${a}–${b} weeks`), `${e.label} ${a}-${b} weeks`);
  }
});

test('ground rules: estimates, AI label, privacy, no fabricated proof', () => {
  assert.match(body, /planning estimate/i);
  assert.match(body, /written quote/i);
  assert.ok(body.includes('AI visualisation'));
  assert.ok(body.includes('until you send an order'));
  assert.match(body, /don't hold any [\w ,]*certification/i);
  assert.match(body, /draft under review/i);
  for (const bad of [/testimonial/i, /(customer|client|star) reviews?|\d+ reviews|★/i, /as seen in/i, /award/i, /(we are|is|are) certified\b(?!\?)/i, /\d[\d,]* (happy )?(clients|customers)/i, /guarantee/i])
    assert.doesNotMatch(body, bad);
});

test('page shell: layout, theme, dark mode and phone viewport', () => {
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(html, /<meta name="color-scheme" content="light dark">/);
  assert.match(html, /href="assets\/theme\.css"/);
  assert.match(html, /<script type="module" src="assets\/layout\.js"><\/script>/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/, 'no CDN scripts');
  assert.doesNotMatch(html, /#[0-9a-f]{3,6}\b(?![^<]*<\/script>)/i, 'colours come from theme tokens');
  for (const [, href] of html.matchAll(/href="([^"#]+\.html)/g)) assert.match(href, /^[\w-]+\.html$/);
});
