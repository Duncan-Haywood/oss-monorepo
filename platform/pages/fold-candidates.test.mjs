// fold-candidates.mjs: which thin posts to fold together, bets first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { betOf, foldGroups, summary } from './fold-candidates.mjs';

const post = (slug, project, tags, words) => ({ slug, project, tags: [project, ...tags], words, title: slug, source: `docs/posts/x-${slug}.md` });

test('thin posts group by shared tag; the longest post on the tag is the target', () => {
  const posts = [
    post('a', 'wf', ['testing'], 100),
    post('b', 'wf', ['testing', 'performance'], 120),
    post('c', 'wf', ['testing'], 90),
    post('d', 'wf', ['performance'], 80),
    post('long', 'wf', ['testing'], 1500),
    post('other', 'shed', ['testing'], 50),
  ];
  const r = foldGroups(posts, 'wf', 500);
  assert.equal(r.live, 5);
  assert.equal(r.thin, 4);
  assert.equal(r.groups.length, 1, 'performance has one post left once b sits under testing');
  assert.equal(r.groups[0].tag, 'testing');
  assert.equal(r.groups[0].target, 'writing/long/');
  assert.deepEqual(r.groups[0].posts.map((p) => p.slug), ['c', 'a', 'b'], 'smallest first');
  assert.deepEqual(r.loose.map((p) => p.slug), ['d']);
});

test('with no long post on the tag, the target is a consolidated post to write', () => {
  const r = foldGroups([post('a', 'wf', ['testing'], 100), post('b', 'wf', ['testing'], 100)], 'wf');
  assert.match(r.groups[0].target, /^writing\/<new wf testing post>\/$/);
});

test('generic tags and the product slug never form a group', () => {
  const r = foldGroups([post('a', 'wf', ['ventures'], 100), post('b', 'wf', ['ventures'], 100)], 'wf');
  assert.equal(r.groups.length, 0);
  assert.equal(r.loose.length, 2);
});

test('summary lists bet front doors first, by bet rank, then by thin count', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'fold-cand-'));
  mkdirSync(path.join(root, 'portfolio/monetization'), { recursive: true });
  writeFileSync(path.join(root, 'portfolio/monetization/verticals.json'), JSON.stringify({
    bets: { payapps: { rank: 1 }, takeoff: { rank: 6 } },
    ventures: [{ venture: 'shed', front_door_for: 'payapps' }, { venture: 'wf', front_door_for: 'takeoff' }, { venture: 'old', front_door_for: null }],
  }));
  const bets = betOf(root);
  assert.equal(bets.map.get('payapps'), 'payapps', "a bet's own directory counts");
  const posts = [
    ...['a', 'b', 'c', 'd'].map((s) => post(`old-${s}`, 'old', [], 100)),
    ...['a', 'b'].map((s) => post(`wf-${s}`, 'wf', [], 100)),
    ...['a', 'b'].map((s) => post(`shed-${s}`, 'shed', [], 100)),
    post('lone', 'lone', [], 100),
  ];
  assert.deepEqual(summary(posts, bets).map((r) => [r.project, r.bet]), [['shed', 'payapps'], ['wf', 'takeoff'], ['old', null]]);
});

test('a post tagged with the product but filed under another topic still counts', () => {
  // Testing and customer posts have no `project` (writing.mjs projectOf); their tag still names it.
  const stray = (slug) => ({ slug, project: undefined, tags: ['construction', 'wf', 'bid-leveling'], words: 200, title: slug, source: `docs/posts/x-${slug}.md` });
  const posts = [post('a', 'wf', ['testing'], 100), stray('bid-1'), stray('bid-2'), stray('loose-none')];
  posts.push({ ...stray('untagged'), tags: ['construction'] });
  const r = foldGroups(posts, 'wf', 500);
  assert.equal(r.live, 4);
  assert.deepEqual(r.groups.map((g) => g.tag), ['bid-leveling']);
  const row = summary(posts, { map: new Map(), rank: new Map() }).find((x) => x.project === 'wf');
  assert.equal(row.thin, 4, 'summary counts the stray posts under wf, not the untagged one');
});
