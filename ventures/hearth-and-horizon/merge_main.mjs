#!/usr/bin/env node
// Merges main into a story branch and settles the conflicts every story PR
// has with every other one, so a queue of finished stories can land in turn.
//
//   git merge origin/main; node merge_main.mjs
//                                  finish a conflicted merge already started (the usual
//                                  way on a story branch from before this file existed:
//                                  the merge brings the file in)
//   node merge_main.mjs [ref]      start the merge of ref (default origin/main) itself
//
// Why: each story PR rewrites the same generated files (index.html, feed.xml,
// the shelf feeds, sitemap.xml, llms.txt, the README's story list) and appends
// to the same hand-kept lists (DONE.md, subjects.txt, BIBLE.md's craft notes).
// When the merge gates stopped on 2026-12-02, 23 finished story PRs queued up
// behind them; merged in number order onto one branch, 21 of the 23 conflicted
// with the ones before, and every merge re-breaks the rest. By hand that is
// about twenty rounds of "merge main, fix feed.xml, regenerate, test".
//
// What it does, file by file, once the merge has stopped on its conflicts:
// - a file generate.mjs writes in full: take this branch's side, then regenerate
//   (the stories from both sides are in stories/*.md, so the output is right);
// - README.md: the same, when every conflict sits inside the generated
//   stories:start / stories:end list;
// - any other text file in this venture: keep both sides (a line union) only
//   when each conflict is two additions at the same place (an empty base), as
//   when two runs each append a DONE.md entry or a craft-checklist paragraph;
// - anything else (an edit both sides made to the same lines, a file outside
//   this venture, a delete): left conflicted for a person, and the run exits 1.
// Then `node generate.mjs`, `node bible_done.mjs` (which re-sorts the timeline)
// and `node --test`. It stages the result and does not commit, so the caller
// writes the commit message (with the repository's trailers) and pushes.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { README_END, README_START } from './stories.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/**
 * Splits text holding diff3-style conflict markers into plain lines (strings)
 * and hunks { ours, base, theirs, line } (arrays of lines). base is null when
 * the markers carry no base section (merge.conflictStyle=merge).
 */
export function parseConflicts(text) {
  const lines = text.split('\n');
  const parts = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!lines[i].startsWith('<<<<<<< ')) { parts.push(lines[i]); continue; }
    const hunk = { ours: [], base: null, theirs: [], line: i + 1 };
    let section = 'ours';
    for (i += 1; i < lines.length && !lines[i].startsWith('>>>>>>> '); i += 1) {
      const l = lines[i];
      if (l.startsWith('||||||| ') || l === '|||||||') { section = 'base'; hunk.base = []; continue; }
      if (l === '=======') { section = 'theirs'; continue; }
      hunk[section].push(l);
    }
    if (i >= lines.length) throw new Error(`unterminated conflict at line ${hunk.line}`);
    parts.push(hunk);
  }
  return parts;
}

const isHunk = (p) => typeof p !== 'string';

/** Joins parsed parts back, choosing each hunk's lines with pick(hunk). */
function join(parts, pick) {
  return parts.flatMap((p) => (isHunk(p) ? pick(p) : [p])).join('\n');
}

export const hasConflicts = (text) => parseConflicts(text).some(isHunk);

/** Takes this branch's side of every conflict. */
export function takeOurs(text) {
  return join(parseConflicts(text), (h) => h.ours);
}

/**
 * Splits lines into entries: a line that does not start with whitespace opens
 * an entry, and indented continuation lines belong to it (a wrapped DONE.md
 * bullet is one entry).
 */
function entries(lines) {
  const out = [];
  for (const l of lines) {
    if (out.length && /^\s+\S/.test(l)) out[out.length - 1].push(l);
    else out.push([l]);
  }
  return out;
}

/**
 * Keeps both sides (ours, then theirs) when every hunk is two additions at
 * the same place; returns null when a hunk has a non-empty or missing base.
 * An entry theirs adds that ours already has, word for word, is kept once:
 * a re-land branch carries entries that main already merged (2026-12-06: two
 * DONE.md entries came in twice when PR #21689 was merged after them).
 */
export function unionAdditions(text) {
  const parts = parseConflicts(text);
  for (const p of parts) {
    if (!isHunk(p)) continue;
    if (p.base === null || p.base.some((l) => l.trim() !== '')) return null;
  }
  return join(parts, (h) => {
    const have = new Set(entries(h.ours).map((e) => e.join('\n')).filter((e) => e.trim() !== ''));
    const extra = entries(h.theirs).filter((e) => !have.has(e.join('\n'))).flat();
    return [...h.ours, ...extra];
  });
}

/**
 * Entries (see entries()) that appear more than once in a hand-kept list.
 * git merges two copies of the same entry cleanly when they sit in
 * different places, as when a story landed on main by its own PR and again
 * from a re-land branch (2026-12-06, DONE.md).
 */
export function duplicateEntries(text) {
  const seen = new Set();
  const dups = [];
  for (const e of entries(text.split('\n'))) {
    const key = e.join('\n');
    if (!key.startsWith('- ')) continue;
    if (seen.has(key)) dups.push(e[0].slice(0, 80));
    seen.add(key);
  }
  return dups;
}

/** True when every conflict lies between README_START and README_END. */
export function conflictsInsideStoryList(text) {
  let inside = false;
  for (const line of text.split('\n')) {
    if (line === README_START) inside = true;
    else if (line === README_END) inside = false;
    else if (line.startsWith('<<<<<<< ') && !inside) return false;
  }
  return true;
}

/**
 * Decides one conflicted file. rel is relative to this venture; generated is
 * the set of paths generate.mjs writes. Returns { text, how } or { text: null, why }.
 */
export function resolveFile(rel, text, generated) {
  if (rel === 'README.md') {
    if (conflictsInsideStoryList(text)) return { text: takeOurs(text), how: 'story list, regenerated' };
    return { text: null, why: 'a conflict outside the generated story list' };
  }
  if (generated.has(rel)) return { text: takeOurs(text), how: 'generated, regenerated' };
  const union = unionAdditions(text);
  if (union !== null) return { text: union, how: 'both sides added lines here: kept both' };
  return { text: null, why: 'both sides changed the same lines' };
}

function git(args, opts = {}) {
  return execFileSync('git', args, { cwd: HERE, encoding: 'utf8', ...opts });
}

function run(cmd, args) {
  console.log(`$ ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd: HERE, stdio: 'inherit' });
}

async function main(ref) {
  const top = git(['rev-parse', '--show-toplevel']).trim();
  const prefix = path.relative(top, HERE).split(path.sep).join('/') + '/';
  let merging = true;
  try { git(['rev-parse', '-q', '--verify', 'MERGE_HEAD'], { stdio: 'pipe' }); } catch { merging = false; }
  if (merging) {
    console.log('merge_main: finishing the merge already in progress');
  } else {
    if (git(['status', '--porcelain', '--untracked-files=no']).trim()) {
      console.error('merge_main: commit or stash your changes first');
      return 2;
    }
    try {
      git(['merge', '--no-commit', '--no-ff', ref], { stdio: 'pipe' });
    } catch {
      // A conflicted merge exits non-zero; the unmerged list below says what is left.
    }
  }
  const unmerged = git(['diff', '--name-only', '--diff-filter=U'], { cwd: top }).split('\n').filter(Boolean);
  const { buildAll } = await import('./generate.mjs');
  const generated = new Set(Object.keys(buildAll()));
  const left = [];
  for (const file of unmerged) {
    if (!file.startsWith(prefix)) { left.push(`${file}: outside ${prefix}`); continue; }
    const rel = file.slice(prefix.length);
    try {
      git(['checkout', '--conflict=diff3', '--', file], { cwd: top, stdio: 'pipe' });
    } catch {
      left.push(`${file}: not a two-sided text conflict (deleted or renamed on one side)`);
      continue;
    }
    const abs = path.join(top, file);
    const result = resolveFile(rel, readFileSync(abs, 'utf8'), generated);
    if (result.text === null) { left.push(`${file}: ${result.why}`); continue; }
    writeFileSync(abs, result.text);
    git(['add', '--', file], { cwd: top });
    console.log(`resolved ${rel} (${result.how})`);
  }
  if (left.length) {
    console.error(`merge_main: left for a person (finish by hand, or git merge --abort):\n  ${left.join('\n  ')}`);
    return 1;
  }
  const dups = duplicateEntries(readFileSync(path.join(HERE, 'DONE.md'), 'utf8'));
  if (dups.length) {
    console.error(`merge_main: DONE.md holds these entries twice; delete one copy of each, then rerun:\n  ${dups.join('\n  ')}`);
    return 1;
  }
  run('node', ['generate.mjs']);
  run('node', ['bible_done.mjs']);
  git(['add', '-u', '--', '.']);
  try {
    run('node', ['--test']);
  } catch {
    console.error('merge_main: tests fail after the merge; the merge is staged, not committed');
    return 1;
  }
  console.log(`merge_main: ${ref} merged and staged with ${unmerged.length} conflict(s) settled; commit it (git commit) and push`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv[2] || 'origin/main');
}
