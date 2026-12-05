// The overlong-title ratchet (title-length.mjs): no new venture page with a
// <title> over 70 characters, and the baseline shrinks as titles are fixed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { titleLength, scan, compare, readBaseline, htmlPages, MAX } from './title-length.mjs';

test('length counts decoded characters, collapses whitespace', () => {
  assert.equal(titleLength('<title>A &amp; B</title>'), 5);
  assert.equal(titleLength('<title>\n  A\n  B </title>'), 3);
  assert.equal(titleLength('<title>Caf&#233; &#x2014; x</title>'), 8);
  assert.equal(titleLength('<title>&#x110000;</title>'), 10);
  assert.equal(titleLength('<title>  </title>'), null);
  assert.equal(titleLength('<p>no title</p>'), null);
});

// A local `node src/build.mjs` leaves a git-ignored dist/ that CI never has; it
// failed venture-preflight on six pages (run record 2026-11-28T08:46).
test('scan skips git-ignored pages a local build left behind', () => {
  const root = mkdtempSync(join(tmpdir(), 'tl-git-'));
  execFileSync('git', ['init', '-q'], { cwd: root });
  writeFileSync(join(root, '.gitignore'), 'dist/\n');
  mkdirSync(join(root, 'dist'));
  const page = `<html><title>${'x'.repeat(MAX + 1)}</title></html>`;
  writeFileSync(join(root, 'dist', 'built.html'), page);
  writeFileSync(join(root, 'kept.html'), page);
  const found = Object.keys(scan(root));
  assert.equal(found.length, 1);
  assert.match(found[0], /kept\.html$/);
});

test('scan finds long titles and skips node_modules and fragments', () => {
  const root = mkdtempSync(join(tmpdir(), 'tl-'));
  const long = 'x'.repeat(MAX + 1);
  mkdirSync(join(root, 'v', 'node_modules'), { recursive: true });
  writeFileSync(join(root, 'v', 'long.html'), `<html><title>${long}</title></html>`);
  writeFileSync(join(root, 'v', 'ok.html'), `<html><title>short</title></html>`);
  writeFileSync(join(root, 'v', 'frag.html'), `<title>${long}</title>`);
  writeFileSync(join(root, 'v', 'node_modules', 'dep.html'), `<html><title>${long}</title></html>`);
  const found = Object.keys(scan(root));
  assert.equal(found.length, 1);
  assert.match(found[0], /v\/long\.html$/);
});

// typecheck.test.mjs creates and removes fixtures under ventures/ while this
// file runs beside it; a directory gone mid-walk threw ENOENT (2026-11-28/29).
test('a page or directory removed during the walk is skipped, not thrown', () => {
  const root = mkdtempSync(join(tmpdir(), 'tl-gone-'));
  mkdirSync(join(root, 'a'));
  mkdirSync(join(root, 'b', 'c'), { recursive: true });
  writeFileSync(join(root, 'a', 'x.html'), '<html><title>x</title></html>');
  writeFileSync(join(root, 'b', 'c', 'y.html'), '<html><title>y</title></html>');
  writeFileSync(join(root, 'b', 'z.html'), '<html><title>z</title></html>');
  const seen = [];
  for (const [f] of htmlPages(root)) {
    seen.push(f);
    // after the first page, delete everything else: listed entries vanish
    rmSync(join(root, 'b'), { recursive: true, force: true });
  }
  assert.equal(seen.length, 1);
});

test('compare names new offenders and fixed entries', () => {
  assert.deepEqual(compare({ a: 80, c: 90 }, ['a', 'b']), { added: ['c'], fixed: ['b'] });
});

test('no venture page outside the baseline has a title over 70 characters', () => {
  const { added, fixed } = compare(scan(), readBaseline());
  assert.deepEqual(added, [], 'shorten these titles to 70 characters or fewer (search words first)');
  assert.deepEqual(fixed, [], 'these now fit: run node platform/pages/title-length.mjs --write');
});
