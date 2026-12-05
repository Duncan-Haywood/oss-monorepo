// llms.txt is a short guide for an LLM choosing a setting, not a research log (quality audit 2026-11-19-changepoint-detector-r2,
// defect 1: one line had grown past 5,000 characters of round-by-round history). Every line stays short, the whole file
// stays small, and every README section it cites by name exists, so a reader can follow the pointer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const here = new URL('.', import.meta.url);
const llms = readFileSync(new URL('llms.txt', here), 'utf8');
const readme = readFileSync(new URL('README.md', here), 'utf8');

test('llms.txt lines stay short enough to read as one feature each', () => {
  const long = llms.split('\n').map((l, i) => [i + 1, l.length]).filter(([, n]) => n > 800);
  assert.deepEqual(long, [], `lines over 800 characters: ${long.map(([i, n]) => `${i} (${n})`).join(', ')}; move the history to README`);
  assert.ok(llms.length < 20000, `llms.txt is ${llms.length} characters; keep it under 20,000`);
});

test('every README section llms.txt cites by name exists', () => {
  const headings = readme.split('\n').filter((l) => l.startsWith('#')).map((l) => l.replace(/^#+\s*/, ''));
  const cited = [...llms.matchAll(/README "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(cited.length > 10);
  const missing = [...new Set(cited)].filter((c) => !headings.some((h) => h.startsWith(c)));
  assert.deepEqual(missing, []);
});
