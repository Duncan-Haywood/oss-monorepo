import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lengthProblems } from './page-lengths.mjs';

const page = (title, desc, og) =>
  `<html><head><title>${title}</title><meta name="description" content="${desc}"><meta property="og:description" content="${og}"></head></html>`;
const none = { 'title-length': [], 'description-length': [], 'og-description-length': [] };

test('a page inside every bar has no problems', () => {
  assert.deepEqual(lengthProblems('ventures/v/a.html', page('t', 'd', 'o'), none), []);
});

test('each overlong field is named with its length and test', () => {
  const p = lengthProblems('ventures/v/a.html', page('x'.repeat(71), 'x'.repeat(161), 'x'.repeat(201)), none);
  assert.equal(p.length, 3);
  assert.match(p[0], /<title> is 71 characters, over 70.*title-length\.test\.mjs/);
  assert.match(p[1], /meta description is 161 .*over 160/);
  assert.match(p[2], /og:description is 201 .*over 200.*og-description-length\.test\.mjs/);
});

test('a page its baseline lists is allowed, another page is not', () => {
  const html = page('t', 'd', 'x'.repeat(250));
  const b = { ...none, 'og-description-length': ['ventures/v/old.html'] };
  assert.deepEqual(lengthProblems('ventures/v/old.html', html, b), []);
  assert.equal(lengthProblems('ventures/v/new.html', html, b).length, 1);
});

test('the real baselines load when none are passed', () => {
  assert.ok(Array.isArray(lengthProblems('ventures/none/x.html', page('t', 'd', 'o'))));
});
