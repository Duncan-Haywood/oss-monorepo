// Petal & Wing: 3D rotate preview for a jewelry piece.
//
// Loads web3d/<id>.glb (written by jewelry/src/export_web3d.py: metres, +Y up,
// +Z towards the viewer, meshes `metal` and `stones`), lights it with a room
// environment so metal reads as metal, turns slowly until the shopper drags
// it, and swaps the metal colour in place. three.js is vendored under
// vendor/three/ and only loaded when a viewer is mounted.
//
// The model is the CAD model the piece is cast from, shown at catalogue
// detail: the label says "3D model", never "photo".

/** Metal looks for metalness 1 (linear RGB, roughness), from jewelry/AR_TRYON.md. */
export const METALS = {
  silver: { c: [0.96, 0.95, 0.93], r: 0.18, label: 'Sterling silver' },
  yellow: { c: [1.0, 0.77, 0.37], r: 0.2, label: 'Yellow gold' },
  rose: { c: [0.98, 0.66, 0.53], r: 0.2, label: 'Rose gold' },
  white: { c: [0.86, 0.86, 0.84], r: 0.16, label: 'White gold' },
};

/** Which METALS look to use for a catalogue metal key ("silver", "vermeil_yellow", "gold14_rose" ...). */
export function metalLook(key) {
  const k = String(key || '').toLowerCase();
  if (k.includes('rose')) return 'rose';
  if (k.includes('white') || k.includes('platinum')) return 'white';
  if (k.includes('yellow') || k.includes('vermeil') || (k.includes('gold') && !k.includes('white'))) return 'yellow';
  return 'silver';
}

/**
 * A checked model reference: {pack, offset, length} with a same-site pack path
 * (web3d/<set>-pack.glb, from jewelry/src/pack_web3d.py), or null.
 */
export function modelRef(model) {
  if (!model || typeof model !== 'object') return null;
  const { pack, offset, length } = model;
  if (!/^web3d\/[a-z0-9][a-z0-9-]{0,40}-pack\.glb$/.test(String(pack || ''))) return null;
  if (!Number.isInteger(offset) || !Number.isInteger(length) || offset < 0 || length < 12 || length > 8 * 1024 * 1024) return null;
  return { pack, offset, length };
}

const packCache = new Map();

/**
 * The bytes of one model: an HTTP Range request for just its slice of the
 * pack, or, when the host answers with the whole file (200), that file sliced
 * here and kept for the next piece from the same set.
 */
export async function fetchModelBytes(model, fetchFn = globalThis.fetch) {
  const ref = modelRef(model);
  if (!ref) throw new Error('No 3D model for this piece.');
  const end = ref.offset + ref.length;
  let whole = packCache.get(ref.pack);
  if (!whole) {
    const r = await fetchFn(ref.pack, { headers: { Range: `bytes=${ref.offset}-${end - 1}` } });
    if (r.status === 206) {
      const buf = await r.arrayBuffer();
      if (buf.byteLength !== ref.length) throw new Error('The 3D model did not download completely.');
      return buf;
    }
    if (!r.ok) throw new Error(`The 3D model could not be loaded (${r.status}).`);
    whole = await r.arrayBuffer();
    packCache.set(ref.pack, whole);
  }
  if (whole.byteLength < end) throw new Error('The 3D model pack is shorter than expected.');
  return whole.slice(ref.offset, end);
}

/** Whether this browser can draw WebGL (false in Node and in browsers with it off). */
export function webglAvailable(doc = globalThis.document) {
  try {
    const c = doc && doc.createElement('canvas');
    return Boolean(c && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

let threePromise = null;
function loadThree() {
  if (!threePromise) {
    threePromise = Promise.all([
      import('../vendor/three/three.module.min.js'),
      import('../vendor/three/addons/loaders/GLTFLoader.js'),
      import('../vendor/three/addons/controls/OrbitControls.js'),
      import('../vendor/three/addons/environments/RoomEnvironment.js'),
    ]).then(([THREE, { GLTFLoader }, { OrbitControls }, { RoomEnvironment }]) => ({ THREE, GLTFLoader, OrbitControls, RoomEnvironment }));
  }
  return threePromise;
}

/** Load three.js and a model (shared with js/tryon.js). Resolves {THREE, gltf, ...}. */
export async function loadModel(model) {
  const [lib, bytes] = await Promise.all([loadThree(), fetchModelBytes(model)]);
  const gltf = await new lib.GLTFLoader().parseAsync(bytes, '');
  return { ...lib, gltf };
}

/** Give stones a little sparkle (cubic zirconia ior ~2.15), as AR_TRYON.md suggests. */
export function dressStones(THREE, stones) {
  if (!stones) return;
  stones.traverse((o) => {
    if (!o.isMesh) return;
    const col = o.material.color.clone();
    o.material = new THREE.MeshPhysicalMaterial({
      color: col, metalness: 0, roughness: 0.03, ior: 2.15, specularIntensity: 1, clearcoat: 1,
      emissive: col, emissiveIntensity: 0.18,
    });
  });
}

/** Show or hide the stones (the "no stones" variants are all metal). */
export function showStones(root, on) {
  root.traverse((o) => { if (o.name === 'stones') o.visible = Boolean(on); });
}

/** Set a metal look on the `metal` mesh (and anything else tagged as metal). */
export function applyMetal(THREE, root, key) {
  const v = METALS[metalLook(key)];
  root.traverse((o) => {
    if (!o.isMesh || !(o.name === 'metal' || (o.material && o.material.name === 'metal') || o.userData.metal)) return;
    o.material.color.setRGB(v.c[0], v.c[1], v.c[2], THREE.LinearSRGBColorSpace);
    o.material.metalness = 1;
    o.material.roughness = v.r;
  });
}

/**
 * Mount a rotating viewer in `el`. Options: {model, metal, autoRotate}.
 * Resolves {setMetal(key), dispose()}; rejects when the model cannot load
 * (the caller keeps its still image).
 */
export async function mountViewer(el, { model, metal = 'silver', stones = true, autoRotate = true } = {}) {
  if (!modelRef(model) || !webglAvailable()) throw new Error('3D preview unavailable');
  const { THREE, OrbitControls, RoomEnvironment, gltf } = await loadModel(model);

  const w = () => Math.max(1, el.clientWidth);
  const h = () => Math.max(1, el.clientHeight || el.clientWidth);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
  renderer.setSize(w(), h());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.className = 'v3d-canvas';
  renderer.domElement.setAttribute('aria-label', 'Interactive 3D model: drag to turn, pinch or scroll to zoom');
  renderer.domElement.setAttribute('role', 'img');
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(0.3, 0.6, 0.4);
  scene.add(key);

  const piece = gltf.scene;
  dressStones(THREE, piece.getObjectByName('stones'));
  applyMetal(THREE, piece, metal);
  showStones(piece, stones);
  // Centre the piece on its bounding box (world space: the GLB scale sits on the nodes).
  const holder = new THREE.Group();
  holder.add(piece);
  scene.add(holder);
  const box = new THREE.Box3().setFromObject(holder);
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length();
  piece.position.sub(centre);

  const camera = new THREE.PerspectiveCamera(30, w() / h(), size / 100, size * 20);
  // Three-quarter view from the front and a little above.
  camera.position.set(size * 0.9, size * 0.7, size * 1.6);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = size * 0.6;
  controls.maxDistance = size * 4;
  const reduce = globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotate = autoRotate && !reduce;
  controls.autoRotateSpeed = 1.6;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  let visible = true;
  let raf = 0;
  const io = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible && !raf) loop(); })
    : null;
  if (io) io.observe(el);
  const ro = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => { renderer.setSize(w(), h()); camera.aspect = w() / h(); camera.updateProjectionMatrix(); })
    : null;
  if (ro) ro.observe(el);

  function loop() {
    raf = 0;
    if (!visible) return;
    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  }
  loop();

  return {
    setMetal(k) { applyMetal(THREE, piece, k); },
    setStones(on) { showStones(piece, on); },
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      controls.dispose();
      renderer.dispose();
      pmrem.dispose();
      renderer.domElement.remove();
    },
  };
}
