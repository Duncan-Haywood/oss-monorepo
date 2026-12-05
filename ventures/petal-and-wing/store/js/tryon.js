// Petal & Wing: camera try-on for jewelry (a preview, not a fitting).
//
// The shopper taps "Try on"; only then does the page ask for the camera and
// load MediaPipe (hand and face landmark models from Google's MediaPipe, run
// in the browser). Video frames stay on the device: nothing is uploaded.
// The piece is drawn at its true size from the model's own anchors
// (jewelry/AR_TRYON.md): a ring sits on the ring finger at the size it is
// made in, so a thicker finger shows it too small, which is honest and works
// as a size hint. Placement offsets are heuristics, and the view says so.
//
// Supported: rings and cuffs/bangles (hand), studs and drops (both ears),
// tiaras and pendants (face). Other pieces show the 3D view only.
//
// The pose maths is pure and exported for js/tryon.test.mjs.

import { loadModel, dressStones, applyMetal, showStones, modelRef, webglAvailable } from './viewer3d.js';

export const MP_VERSION = '0.10.14';
export const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
export const MODELS = {
  hand: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
};
export const IRIS_M = 0.0117; // human iris diameter, about 11.7 mm

/** Which tracker a piece type needs, or '' when try-on is not offered. */
export function trackerFor(type) {
  return { ring: 'hand', wrapped: 'hand', stud: 'face', drop: 'face', tiara: 'face', pendant: 'face' }[type] || '';
}

/** Copy of the try-on note shown before the camera starts. */
export const PRIVACY_NOTE = 'Your camera picture stays on this device: nothing is uploaded or saved. '
  + 'Tapping Start loads Google’s MediaPipe hand and face models from jsDelivr and Google, which see your '
  + 'device’s address like any download. The piece is shown at its real size; placement is approximate.';

// ---------- vector helpers ----------

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
const len2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** A landmark {x, y, z} (normalised image coords) -> overlay pixels (x right, y up, origin centre). */
export function toPx(lm, W, H, mirror = true) {
  return [(mirror ? 0.5 - lm.x : lm.x - 0.5) * W, (0.5 - lm.y) * H, -lm.z * W];
}

/** A world landmark vector (metres, x right, y down, z away) -> overlay axes (mirrored like the video). */
export function toScene(v, mirror = true) {
  return [mirror ? -v.x : v.x, -v.y, -v.z];
}

/** Orthonormal basis (x, y, z) with z along `axis` and y as close to `up` as possible. */
export function basisFrom(axis, up) {
  const z = norm(axis);
  let y = sub(up, mul(z, dot(up, z)));
  if (len(y) < 1e-6) y = Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  y = norm(sub(y, mul(z, dot(y, z))));
  const x = cross(y, z);
  return { x, y, z };
}

/** Basis with y = up and z = front, made orthonormal (for faces and flat pieces). */
export function basisUpFront(up, front) {
  const y = norm(up);
  let z = sub(front, mul(y, dot(front, y)));
  if (len(z) < 1e-6) z = [0, 0, 1];
  z = norm(z);
  return { x: cross(y, z), y, z };
}

// ---------- hand placements ----------

/** Pixels per metre from the palm width (index MCP 5 to pinky MCP 17). */
export function palmScale(lms, world, W, H, mirror = true) {
  const px = len2(toPx(lms[5], W, H, mirror), toPx(lms[17], W, H, mirror));
  const m = len(sub(toScene(world[5], mirror), toScene(world[17], mirror)));
  return m > 0 ? px / m : 0;
}

/** Normal to the back of the hand. sign flips it (handedness and mirroring decide; the UI offers a flip). */
export function backOfHand(world, mirror = true, sign = 1) {
  const w0 = toScene(world[0], mirror);
  const a = sub(toScene(world[5], mirror), w0);
  const b = sub(toScene(world[17], mirror), w0);
  return mul(norm(cross(a, b)), sign);
}

/** Sign for backOfHand from MediaPipe handedness ('Left' | 'Right'). */
export function handSign(handedness, mirror = true) {
  const right = String(handedness || '').toLowerCase().startsWith('r');
  return (right ? 1 : -1) * (mirror ? -1 : 1);
}

/** Ring on the base of the ring finger: {pos, basis, scale}. t is the heuristic position along 13->14. */
export function ringPose(lms, world, W, H, { mirror = true, sign = 1, t = 0.35 } = {}) {
  const pos = lerp(toPx(lms[13], W, H, mirror), toPx(lms[14], W, H, mirror), t);
  const axis = sub(toScene(world[14], mirror), toScene(world[13], mirror));
  const basis = basisFrom(axis, backOfHand(world, mirror, sign));
  return { pos, basis, scale: palmScale(lms, world, W, H, mirror) };
}

/** Cuff or bangle just above the wrist crease: {pos, basis, scale}. */
export function wristPose(lms, world, W, H, { mirror = true, sign = 1 } = {}) {
  const p0 = toPx(lms[0], W, H, mirror);
  const p9 = toPx(lms[9], W, H, mirror);
  const pos = add(p0, mul(sub(p0, p9), 0.25));
  const axis = sub(toScene(world[0], mirror), toScene(world[9], mirror));
  const basis = basisFrom(axis, backOfHand(world, mirror, sign));
  return { pos, basis, scale: palmScale(lms, world, W, H, mirror) };
}

// ---------- face placements ----------

/** Pixels per metre from the iris (points 468-472 and 473-477). */
export function irisScale(lms, W, H, mirror = true) {
  const p = (i) => toPx(lms[i], W, H, mirror);
  const one = (a, b, c, d) => (len2(p(a), p(b)) + len2(p(c), p(d))) / 2;
  const px = (one(469, 471, 470, 472) + one(474, 476, 475, 477)) / 2;
  return px / IRIS_M;
}

/** Face up (chin 152 -> forehead 10) in overlay pixels, unit length. */
export function faceUp(lms, W, H, mirror = true) {
  const v = sub(toPx(lms[10], W, H, mirror), toPx(lms[152], W, H, mirror));
  return norm([v[0], v[1], 0]);
}

/**
 * Ear lobe estimates: [left-of-screen, right-of-screen] pixel points. Heuristics to tune on real
 * photos: k of the face height down from the face-edge points 234 and 454, then out_m (metres)
 * outwards, away from the nose, since those points sit on the cheek just in front of the ear.
 */
export function lobes(lms, W, H, mirror = true, k = 0.12, out_m = 0.006) {
  const down = mul(sub(toPx(lms[152], W, H, mirror), toPx(lms[10], W, H, mirror)), k);
  const s = out_m ? irisScale(lms, W, H, mirror) : 0;
  const nose = toPx(lms[1], W, H, mirror);
  return [234, 454].map((i) => {
    const p = toPx(lms[i], W, H, mirror);
    const dir = norm([p[0] - nose[0], 0, 0]);
    return add(add(p, down), mul(dir, out_m * s));
  }).sort((a, b) => a[0] - b[0]);
}

/** Head yaw estimate in [-1, 1] from the nose (1) between the face edges (234, 454). 0 = facing the camera. */
export function yaw(lms) {
  const a = lms[234].x;
  const b = lms[454].x;
  const n = lms[1].x;
  const w = b - a;
  return w ? Math.max(-1, Math.min(1, ((n - a) / w) * 2 - 1)) : 0;
}

/** Tiara: bottom of the band ~20 mm above the forehead point (heuristic), facing the camera. */
export function tiaraPose(lms, W, H, { mirror = true, above_m = 0.02 } = {}) {
  const s = irisScale(lms, W, H, mirror);
  const up = faceUp(lms, W, H, mirror);
  const pos = add(toPx(lms[10], W, H, mirror), mul(up, above_m * s));
  return { pos, basis: basisUpFront(up, [0, 0, 1]), scale: s };
}

/** Pendant: bail ~95 mm below the chin (about a 16-18 in chain; heuristic), hanging straight down. */
export function pendantPose(lms, W, H, { mirror = true, below_m = 0.095 } = {}) {
  const s = irisScale(lms, W, H, mirror);
  const up = faceUp(lms, W, H, mirror);
  const pos = sub(toPx(lms[152], W, H, mirror), mul(up, below_m * s));
  return { pos, basis: basisUpFront([0, 1, 0], [0, 0, 1]), scale: s, chainFrom: [toPx(lms[132], W, H, mirror), toPx(lms[361], W, H, mirror)] };
}

// ---------- smoothing ----------

/** Exponential smoothing of a pose (alpha 0..1, higher follows faster). */
export function smooth(prev, next, alpha = 0.45) {
  if (!prev) return next;
  const mix = (a, b) => add(mul(a, 1 - alpha), mul(b, alpha));
  const z = norm(mix(prev.basis.z, next.basis.z));
  const basis = basisFrom(z, mix(prev.basis.y, next.basis.y));
  return { ...next, pos: mix(prev.pos, next.pos), basis, scale: prev.scale * (1 - alpha) + next.scale * alpha };
}

/** The model point that sits on the body for each type (metres, GLB frame). */
export function anchorPoint(type, a = {}) {
  const p = { ring: a.center_m, wrapped: a.center_m, stud: a.post_point_m, drop: a.hang_point_m, tiara: a.bottom_center_m, pendant: a.bail_point_m }[type];
  return Array.isArray(p) && p.length === 3 ? p : [0, 0, 0];
}

// ---------- the live view (browser only) ----------

/**
 * Open the try-on view inside `host` for a piece. Options {id, metal, type}.
 * Resolves {setMetal(key), flip(), close()}. Throws when the camera, WebGL or
 * the model cannot be used; the caller shows the message.
 */
export async function openTryOn(host, { model, metal = 'silver', stones = true, type: wantType = '' } = {}) {
  if (!webglAvailable()) throw new Error('This browser cannot draw 3D, so try-on is unavailable.');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser does not offer a camera to web pages.');
  if (!modelRef(model)) throw new Error('No 3D model for this piece.');

  const { THREE, RoomEnvironment, gltf } = await loadModel(model);
  const meta = gltf.scene.userData || {};
  const type = meta.type || wantType;
  const anchors = meta.anchor || {};
  const tracker = trackerFor(type);
  if (!tracker) throw new Error('Try-on is not available for this kind of piece yet.');

  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  const video = document.createElement('video');
  video.className = 'to-video';
  video.playsInline = true;
  video.muted = true;
  video.srcObject = stream;
  await video.play();
  const W = video.videoWidth || 1280;
  const H = video.videoHeight || 720;

  const wrap = document.createElement('div');
  wrap.className = 'to-stage';
  wrap.style.aspectRatio = `${W} / ${H}`;
  wrap.appendChild(video);
  host.replaceChildren(wrap);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.className = 'to-canvas';
  wrap.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -20000, 20000);

  const proto = gltf.scene;
  dressStones(THREE, proto.getObjectByName('stones'));
  applyMetal(THREE, proto, metal);
  showStones(proto, stones);
  const anchor = anchorPoint(type, anchors);
  const copies = type === 'stud' || type === 'drop' ? 2 : 1;
  const holders = [];
  for (let i = 0; i < copies; i++) {
    const h = new THREE.Group();
    h.matrixAutoUpdate = false;
    h.add(i === 0 ? proto : proto.clone());
    h.visible = false;
    scene.add(h);
    holders.push(h);
  }

  // Depth-only occluders: the finger, the wrist or the head hides the far side of the piece.
  const occMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  let occ = null;
  if (type === 'ring') {
    const r = (anchors.inner_diameter_mm || 16.5) / 2000;
    occ = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.025, 24).rotateX(Math.PI / 2), occMat);
  } else if (type === 'wrapped') {
    const ax = (anchors.inner_semi_axes_mm && anchors.inner_semi_axes_mm.across) || 30;
    const tb = (anchors.inner_semi_axes_mm && anchors.inner_semi_axes_mm.top_bottom) || 25;
    occ = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.06, 32).rotateX(Math.PI / 2).scale(ax / 1000, tb / 1000, 1), occMat);
  } else if (type === 'tiara') {
    const r = ((anchors.head_front_arc_radius_mm || 78) - 2) / 1000;
    occ = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), occMat);
    occ.position.fromArray(anchors.arc_center_m || [0, 0, -0.078]);
  }
  if (occ) { occ.renderOrder = -1; holders[0].add(occ); }

  // A simple chain for pendants: a thin tube from each side of the neck to the bail.
  let chain = null;
  const chainMat = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.2 });
  chainMat.userData.metal = true;
  if (type === 'pendant') { chain = new THREE.Group(); scene.add(chain); }

  const vision = await import(/* @vite-ignore */ `${MP_BASE}/vision_bundle.mjs`);
  const fileset = await vision.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
  const Task = tracker === 'hand' ? vision.HandLandmarker : vision.FaceLandmarker;
  const task = await Task.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODELS[tracker], delegate: 'GPU' },
    runningMode: 'VIDEO',
    ...(tracker === 'hand' ? { numHands: 1 } : { numFaces: 1 }),
  });

  let flipSign = 1;
  const last = [null, null];
  let raf = 0;
  let stopped = false;
  const tmp = new THREE.Matrix4();

  function place(h, pose, i) {
    const p = smooth(last[i], pose);
    last[i] = p;
    const { x, y, z } = p.basis;
    tmp.makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z));
    tmp.scale(new THREE.Vector3(p.scale, p.scale, p.scale));
    const a = new THREE.Vector3(...anchor).applyMatrix4(tmp);
    tmp.setPosition(p.pos[0] - a.x, p.pos[1] - a.y, p.pos[2] - a.z);
    h.matrix.copy(tmp);
    h.visible = true;
  }

  function drawChain(from, to, s) {
    chain.clear();
    const r = 0.0006 * s;
    for (const f of from) {
      const mid = [(f[0] + to[0]) / 2, (f[1] + to[1]) / 2 - 0.01 * s, Math.max(f[2], to[2])];
      const curve = new THREE.CatmullRomCurve3([f, mid, to].map((v) => new THREE.Vector3(...v)));
      chain.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r, 6), chainMat));
    }
  }

  function frame() {
    raf = 0;
    if (stopped) return;
    const now = performance.now();
    const res = task.detectForVideo(video, now);
    for (const h of holders) h.visible = false;
    if (chain) chain.visible = false;
    if (tracker === 'hand' && res.landmarks && res.landmarks[0] && res.worldLandmarks && res.worldLandmarks[0]) {
      const hand = res.handedness && res.handedness[0] && res.handedness[0][0] && res.handedness[0][0].categoryName;
      const sign = handSign(hand) * flipSign;
      const opts = { sign };
      const pose = type === 'ring'
        ? ringPose(res.landmarks[0], res.worldLandmarks[0], W, H, opts)
        : wristPose(res.landmarks[0], res.worldLandmarks[0], W, H, opts);
      place(holders[0], pose, 0);
    } else if (tracker === 'face' && res.faceLandmarks && res.faceLandmarks[0] && res.faceLandmarks[0].length >= 478) {
      const lms = res.faceLandmarks[0];
      if (type === 'tiara') place(holders[0], tiaraPose(lms, W, H), 0);
      else if (type === 'pendant') {
        const pose = pendantPose(lms, W, H);
        place(holders[0], pose, 0);
        const bail = new THREE.Vector3(...anchor).applyMatrix4(holders[0].matrix);
        drawChain(pose.chainFrom, [bail.x, bail.y, bail.z], pose.scale);
        chain.visible = true;
      } else {
        const s = irisScale(lms, W, H);
        const up = faceUp(lms, W, H);
        const basis = type === 'drop' ? basisUpFront([0, 1, 0], [0, 0, 1]) : basisUpFront(up, [0, 0, 1]);
        const y = yaw(lms);
        lobes(lms, W, H).forEach((pos, i) => {
          // Hide a stud whose ear is turned away from the camera.
          const away = (i === 0 && y < -0.55) || (i === 1 && y > 0.55);
          if (!away) place(holders[i], { pos, basis, scale: s }, i);
        });
      }
    }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  frame();

  return {
    setMetal(k) {
      for (const h of holders) applyMetal(THREE, h, k);
      if (chain) applyMetal(THREE, chain, k);
    },
    setStones(on) { for (const h of holders) showStones(h, on); },
    flip() { flipSign = -flipSign; last[0] = null; last[1] = null; },
    close() {
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      if (task && task.close) task.close();
      renderer.dispose();
      pmrem.dispose();
      host.replaceChildren();
    },
  };
}
