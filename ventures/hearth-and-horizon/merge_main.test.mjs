import test from 'node:test';
import assert from 'node:assert/strict';
import { conflictsInsideStoryList, duplicateEntries, hasConflicts, parseConflicts, resolveFile, takeOurs, unionAdditions } from './merge_main.mjs';
import { README_END, README_START } from './stories.mjs';

const hunk = (ours, base, theirs) => [
  '<<<<<<< HEAD', ...ours,
  ...(base === null ? [] : ['||||||| merged common ancestors', ...base]),
  '=======', ...theirs, '>>>>>>> origin/main',
].join('\n');

test('parseConflicts reads diff3 and plain-style hunks', () => {
  const parts = parseConflicts(`a\n${hunk(['x'], [], ['y'])}\nb\n`);
  assert.deepEqual(parts.filter((p) => typeof p !== 'string'), [{ ours: ['x'], base: [], theirs: ['y'], line: 2 }]);
  const plain = parseConflicts(hunk(['x'], null, ['y']));
  assert.equal(plain[0].base, null);
  assert.throws(() => parseConflicts('<<<<<<< HEAD\nx\n'), /unterminated/);
  assert.equal(hasConflicts('no markers\n'), false);
});

test('takeOurs keeps this branch and every line around the hunk', () => {
  assert.equal(takeOurs(`a\n${hunk(['x1', 'x2'], ['o'], ['y'])}\nb\n`), 'a\nx1\nx2\nb\n');
  assert.equal(takeOurs(`${hunk([], ['o'], ['y'])}\nb`), 'b');
});

test('unionAdditions keeps both appended entries, refuses an edit both sides made', () => {
  const appended = `- one\n${hunk(['- mine'], [], ['- theirs'])}\n- last\n`;
  assert.equal(unionAdditions(appended), '- one\n- mine\n- theirs\n- last\n');
  assert.equal(unionAdditions(`x\n${hunk(['a2'], ['a'], ['a3'])}\n`), null);
  assert.equal(unionAdditions(hunk(['a'], null, ['b'])), null, 'no base: cannot tell an addition from an edit');
  assert.equal(unionAdditions(`${hunk(['a'], [''], ['b'])}`), 'a\nb', 'a blank base line still counts as an addition');
});

test('unionAdditions keeps an entry both sides added only once, wrapped lines included', () => {
  const ours = ['- *(Done: A.)* first line', '  wrapped tail', '- *(Done: B.)* b'];
  const theirs = ['- *(Done: A.)* first line', '  wrapped tail', '- *(Done: C.)* c'];
  assert.equal(unionAdditions(hunk(ours, [], theirs)),
    '- *(Done: A.)* first line\n  wrapped tail\n- *(Done: B.)* b\n- *(Done: C.)* c');
  const differentTail = ['- *(Done: A.)* first line', '  another tail'];
  assert.match(unionAdditions(hunk(ours, [], differentTail)), /another tail/, 'an entry that differs is kept');
});

test('README conflicts resolve only inside the generated story list', () => {
  const inside = `# H\n${README_START}\n${hunk(['- s1'], [], ['- s2'])}\n${README_END}\n## How\n`;
  const outside = `# H\n${hunk(['x'], ['o'], ['y'])}\n${README_START}\n${README_END}\n`;
  assert.equal(conflictsInsideStoryList(inside), true);
  assert.equal(conflictsInsideStoryList(outside), false);
  assert.equal(resolveFile('README.md', inside, new Set()).how, 'story list, regenerated');
  assert.equal(resolveFile('README.md', outside, new Set()).text, null);
});

test('resolveFile: generated files take a side, hand-kept ones union or stop', () => {
  const generated = new Set(['feed.xml', 'index.html']);
  const edit = `x\n${hunk(['a2'], ['a'], ['a3'])}\n`;
  assert.equal(resolveFile('feed.xml', edit, generated).text, 'x\na2\n');
  assert.equal(resolveFile('BIBLE.md', edit, generated).text, null);
  assert.match(resolveFile('BIBLE.md', edit, generated).why, /same lines/);
  assert.equal(resolveFile('DONE.md', hunk(['- a'], [], ['- b']), generated).text, '- a\n- b');
});

test('duplicateEntries finds a bullet entry kept twice, wrapped lines included', () => {
  const text = '## A\n- one\n  tail\n- two\n\n## B\n- one\n  tail\n- one\n  other tail\n';
  assert.deepEqual(duplicateEntries(text), ['- one']);
  assert.deepEqual(duplicateEntries('- a\n- b\n'), []);
});
