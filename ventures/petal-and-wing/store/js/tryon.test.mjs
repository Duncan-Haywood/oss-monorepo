import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from './tryon.js';
import * as V from './viewer3d.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('trackers by piece type', () => {
  assert.equal(T.trackerFor('ring'), 'hand');
  assert.equal(T.trackerFor('wrapped'), 'hand');
  assert.equal(T.trackerFor('stud'), 'face');
  assert.equal(T.trackerFor('station'), '');
});

test('landmarks to overlay pixels, mirrored like a selfie', () => {
  assert.deepEqual(T.toPx({ x: 0.25, y: 0.25, z: 0 }, 800, 600, true), [200, 150, -0]);
  assert.deepEqual(T.toPx({ x: 0.25, y: 0.25, z: 0 }, 800, 600, false), [-200, 150, -0]);
});

test('basis is orthonormal with z on the axis', () => {
  const b = T.basisFrom([0, 0, 2], [0.3, 1, 0.5]);
  close(T.len(b.x), 1); close(T.len(b.y), 1); close(T.len(b.z), 1);
  close(T.dot(b.x, b.y), 0); close(T.dot(b.y, b.z), 0);
  assert.deepEqual(b.z, [0, 0, 1]);
  const c = T.basisFrom([0, 1, 0], [0, 1, 0]); // degenerate up
  close(T.dot(c.y, c.z), 0);
});

// A flat synthetic hand facing the camera: wrist at the bottom, fingers up.
function hand() {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const w = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  const set = (i, x, y) => { lm[i] = { x, y, z: 0 }; w[i] = { x: (x - 0.5) * 0.4, y: (y - 0.5) * 0.4, z: 0 }; };
  set(0, 0.5, 0.8); set(5, 0.45, 0.55); set(9, 0.5, 0.55); set(13, 0.55, 0.55); set(14, 0.56, 0.45); set(17, 0.6, 0.57);
  return { lm, w };
}

test('ring pose sits between knuckle and middle joint, axis along the finger, true scale', () => {
  const { lm, w } = hand();
  const p = T.ringPose(lm, w, 1000, 1000, { mirror: false, sign: 1 });
  // 35% from 13 towards 14 in pixels.
  close(p.pos[0], (0.55 + 0.35 * 0.01 - 0.5) * 1000, 1e-6);
  close(p.pos[1], (0.5 - (0.55 - 0.35 * 0.1)) * 1000, 1e-6);
  assert.ok(p.basis.z[1] > 0.9, 'axis points up the finger');
  close(Math.abs(p.basis.y[2]), 1, 1e-6); // back of hand is out of the image plane
  // 0.4 m world across 1000 px image: 2500 px per metre.
  close(p.scale, 2500, 1e-6);
  const flipped = T.ringPose(lm, w, 1000, 1000, { mirror: false, sign: -1 });
  close(flipped.basis.y[2], -p.basis.y[2], 1e-9);
});

test('wrist pose sits beyond the wrist, away from the fingers', () => {
  const { lm, w } = hand();
  const p = T.wristPose(lm, w, 1000, 1000, { mirror: false });
  assert.ok(p.pos[1] < T.toPx(lm[0], 1000, 1000, false)[1]);
  assert.ok(p.basis.z[1] < -0.9);
});

test('iris scale and face placements', () => {
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  // Each iris 0.0117 m = 20 px across in a 1000 px frame -> 1709.4 px/m.
  for (const [c, a, b, d, e] of [[468, 469, 470, 471, 472], [473, 474, 475, 476, 477]]) {
    const cx = c === 468 ? 0.45 : 0.55;
    lm[c] = { x: cx, y: 0.45, z: 0 };
    lm[a] = { x: cx + 0.01, y: 0.45, z: 0 }; lm[d] = { x: cx - 0.01, y: 0.45, z: 0 };
    lm[b] = { x: cx, y: 0.44, z: 0 }; lm[e] = { x: cx, y: 0.46, z: 0 };
  }
  lm[10] = { x: 0.5, y: 0.25, z: 0 }; lm[152] = { x: 0.5, y: 0.75, z: 0 };
  lm[234] = { x: 0.3, y: 0.5, z: 0 }; lm[454] = { x: 0.7, y: 0.5, z: 0 }; lm[1] = { x: 0.5, y: 0.5, z: 0 };
  lm[132] = { x: 0.35, y: 0.65, z: 0 }; lm[361] = { x: 0.65, y: 0.65, z: 0 };
  close(T.irisScale(lm, 1000, 1000), 20 / 0.0117, 1e-6);
  assert.deepEqual(T.faceUp(lm, 1000, 1000), [0, 1, 0]);
  const [l, r] = T.lobes(lm, 1000, 1000);
  assert.ok(l[0] < r[0]);
  close(l[1], -0.12 * 500, 1e-6);
  close(T.yaw(lm), 0, 1e-9);
  const ti = T.tiaraPose(lm, 1000, 1000);
  assert.ok(ti.pos[1] > T.toPx(lm[10], 1000, 1000)[1]);
  const pe = T.pendantPose(lm, 1000, 1000);
  assert.ok(pe.pos[1] < T.toPx(lm[152], 1000, 1000)[1]);
  assert.equal(pe.chainFrom.length, 2);
});

test('smoothing moves part way and keeps an orthonormal basis', () => {
  const a = { pos: [0, 0, 0], basis: T.basisFrom([0, 0, 1], [0, 1, 0]), scale: 100 };
  const b = { pos: [10, 0, 0], basis: T.basisFrom([1, 0, 0], [0, 1, 0]), scale: 200 };
  const s = T.smooth(a, b, 0.5);
  close(s.pos[0], 5); close(s.scale, 150);
  close(T.dot(s.basis.y, s.basis.z), 0);
  assert.equal(T.smooth(null, b), b);
});

test('anchor points by type', () => {
  assert.deepEqual(T.anchorPoint('stud', { post_point_m: [0, 0, -0.001] }), [0, 0, -0.001]);
  assert.deepEqual(T.anchorPoint('ring', {}), [0, 0, 0]);
});

test('viewer helpers: metal looks and safe model paths', () => {
  assert.equal(V.metalLook('vermeil_yellow'), 'yellow');
  assert.equal(V.metalLook('gold14_rose'), 'rose');
  assert.equal(V.metalLook('gold14_white'), 'white');
  assert.equal(V.metalLook('silver'), 'silver');
  assert.equal(V.webglAvailable(undefined), false);
});

test('model references are same-site pack slices only', () => {
  assert.deepEqual(V.modelRef({ pack: 'web3d/s20-pack.glb', offset: 0, length: 1000 }), { pack: 'web3d/s20-pack.glb', offset: 0, length: 1000 });
  for (const bad of [null, {}, { pack: 'https://evil.example/x-pack.glb', offset: 0, length: 100 }, { pack: 'web3d/../x-pack.glb', offset: 0, length: 100 },
    { pack: 'web3d/s20-pack.glb', offset: -1, length: 100 }, { pack: 'web3d/s20-pack.glb', offset: 0, length: 1e9 }]) {
    assert.equal(V.modelRef(bad), null, JSON.stringify(bad));
  }
});

test('fetchModelBytes uses a Range slice, or slices a whole pack the host returned', async () => {
  const pack = new Uint8Array(64).map((_, i) => i).buffer;
  const calls = [];
  const ranged = async (url, init) => { calls.push(init.headers.Range); return { status: 206, ok: true, arrayBuffer: async () => pack.slice(16, 32) }; };
  const a = await V.fetchModelBytes({ pack: 'web3d/s01-pack.glb', offset: 16, length: 16 }, ranged);
  assert.equal(calls[0], 'bytes=16-31');
  assert.equal(new Uint8Array(a)[0], 16);
  let n = 0;
  const whole = async () => { n++; return { status: 200, ok: true, arrayBuffer: async () => pack }; };
  const b = await V.fetchModelBytes({ pack: 'web3d/s02-pack.glb', offset: 32, length: 12 }, whole);
  const c = await V.fetchModelBytes({ pack: 'web3d/s02-pack.glb', offset: 48, length: 12 }, whole);
  assert.equal(new Uint8Array(b)[0], 32);
  assert.equal(new Uint8Array(c)[0], 48);
  assert.equal(n, 1, 'the whole pack is fetched once and reused');
  await assert.rejects(V.fetchModelBytes({ pack: 'web3d/s03-pack.glb', offset: 0, length: 16 }, async () => ({ status: 404, ok: false })));
});
