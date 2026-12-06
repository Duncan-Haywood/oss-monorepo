import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { target } from './redirect.mjs';

test('every workers.dev path goes to the same path on marisstella.app', () => {
  assert.equal(
    target('https://monorepo-projects-site.example.workers.dev/feedback/?a=1'),
    'https://marisstella.app/feedback/?a=1',
  );
});

test('the Worker answers 301', async () => {
  const res = await worker.fetch(new Request('https://x.workers.dev/grants/'));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://marisstella.app/grants/');
});
