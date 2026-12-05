# Web 3D and camera try-on: integration guide for the store

`src/export_web3d.py` turns each built design into two files the store serves:

| File | What it is |
|---|---|
| `web3d/<slug>.glb` | A light web model: at most 24,000 triangles and 400 KB (the triangle budget shrinks until the file fits). It has the meshes `metal` and `stones`. |
| `web3d/<slug>.anchors.json` | The try-on anchors and frame. The same object is also inside the GLB as scene extras, so three.js puts it in `gltf.scene.userData`. |

```
cd src
python3 build.py <slug>                 # or: jtool.py check <slug>
pip install fast-simplification         # the quadric decimator (offline once installed)
python3 export_web3d.py <slug> ...      # or --all; options --tris 24000 --max-kb 400 --no-gems
```

`web3d/` is git-ignored, like `out/` and `render/`. Ship the files as release or store assets.

## 1. The model

- **Units:** metres in scene space, at true size. A US 6 ring is 16.51 mm inside, so its inner diameter is `0.01651` in the scene.
- **Pose:** every type uses +Y up and +Z towards the viewer.
  - **Earrings, pendants and stations:** front +Z, with the loop or bail at +Y.
  - **Rings, cuffs and bangles:** the top or head is at +Y, and the finger or wrist axis lies along Z. A default camera on +Z looks through the hole.
  - **Tiara:** front +Z and up +Y. The head-circle centre is behind it at `(0, 0, -0.078)`.
  - `anchors.frame.cad_to_glb` maps the CAD frame (in mm, as in `pieces.py`) to this frame.
- **Meshes and materials:**
  - Node `metal` holds mesh `metal` (one primitive, material `metal`).
  - Node `stones` holds mesh `stones`, with one primitive per stone colour and materials `stone_<colour>`. three.js loads this mesh as a `Group` named `stones` with one child `Mesh` per colour.
- **Compression:** positions are int16 on a 10 µm grid and normals are int8, using **`KHR_mesh_quantization`**, a required extension. three.js `GLTFLoader` and `<model-viewer>` read it with no extra decoder. Other viewers may not support it (**unverified**). The 1e-5 scale that turns grid units into metres is on the `metal` and `stones` nodes, so measure in world space (`Box3.setFromObject`), not raw geometry.
- **Shading:** the metal has per-corner smooth normals with hard edges where faces meet at more than 40° (auto-smooth, weighted by area and corner angle). The stones are faceted.
- **Checked:** every test GLB passes the Khronos glTF validator (`gltf-validator` 2.0.0-dev.3.10) with 0 errors, 0 warnings and 0 infos, and loads in three.js r170 at true size (see "Test results").
- **Decimation:** the exporter welds vertices on a 0.04 mm grid, then runs quadric edge collapse. The silhouette holds at catalogue zoom; see "Limits" for close-up quality.

```js
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

renderer.toneMapping = THREE.ACESFilmicToneMapping;          // or THREE.NeutralToneMapping (r162+)
scene.environment = new THREE.PMREMGenerator(renderer)       // metals need an environment map,
  .fromScene(new RoomEnvironment(), 0.04).texture;           // or they render black

const gltf = await new GLTFLoader().loadAsync(`/web3d/${slug}.glb`);
const piece = gltf.scene;                 // add to a parent you move; leave piece's own transform alone
const anchors = piece.userData;           // same as <slug>.anchors.json
const metal = piece.getObjectByName('metal');
const stones = piece.getObjectByName('stones');   // may be undefined (no stones / --no-gems)
```

## 2. Swapping the metal colour

These colours are linear-RGB base colours for `metalness: 1`. They are starting points from published
F0 tables for silver and gold; rose and white gold are **approximations tuned by eye, not measured**.
Check them against photos of real samples before the colours are used in marketing images.

| Store key (`costs.json` `color`) | Base colour, linear RGB | sRGB hex | Roughness |
|---|---|---|---|
| `silver` (sterling 925, the GLB default) | 0.96, 0.95, 0.93 | `#faf9f7` | 0.18 |
| `yellow` (14k/18k vermeil or solid) | 1.00, 0.77, 0.37 | `#ffe3a4` | 0.20 |
| `rose` (14k rose) | 0.98, 0.66, 0.53 | `#fdd4c0` | 0.20 |
| `white` (rhodium-plated white gold) | 0.86, 0.86, 0.84 | `#efefec` | 0.16 |

```js
const METALS = {
  silver: {c: [0.96, 0.95, 0.93], r: 0.18}, yellow: {c: [1.00, 0.77, 0.37], r: 0.20},
  rose:   {c: [0.98, 0.66, 0.53], r: 0.20}, white:  {c: [0.86, 0.86, 0.84], r: 0.16},
};
function setMetal(key) {
  const m = metal.material, v = METALS[key];
  m.color.setRGB(...v.c, THREE.LinearSRGBColorSpace);   // linear values; or m.color.set('#ffe3a4') for sRGB hex
  m.metalness = 1; m.roughness = v.r;
}
```

The GLB stones are plain `MeshStandardMaterial` (metalness 0, roughness 0.05) in the brand's pastel palette, from `jlib.STONE_COLORS`.
For more sparkle, swap in `MeshPhysicalMaterial` with `ior` (cubic zirconia about 2.15, moissanite about 2.65,
lab sapphire or spinel about 1.72 to 1.77), `specularIntensity: 1` and a little `emissive` of the same colour
(the catalogue renders use 0.18). Add `transmission` only on desktop, because it costs an extra render pass.

| Colour | sRGB | Colour | sRGB | Colour | sRGB |
|---|---|---|---|---|---|
| white | `#f4f6ff` | pink | `#ff8fc0` | blush | `#ffc4d8` |
| lavender | `#c8a6ff` | aqua | `#8fe3ff` | peach | `#ffc39a` |
| mint | `#a8f0c8` | champagne | `#f2d9a6` | yellow | `#ffe066` |
| ruby | `#e0245e` | sapphire | `#4a6dff` | | |

```js
stones?.traverse(o => { if (o.isMesh) {
  const col = o.material.color.clone();
  o.material = new THREE.MeshPhysicalMaterial({color: col, metalness: 0, roughness: 0.03, ior: 2.15,
    specularIntensity: 1, clearcoat: 1, emissive: col, emissiveIntensity: 0.18});
}});
```

## 3. The anchors (`anchor` in the JSON)

Points end in `_m` and are in scene metres. Directions are unit vectors. An `*_axis` is a line, so either sign is valid. A `fit` value of 1.0 means the
exporter found the loop or bail in the metal where the builder puts it. Anything under 0.8 prints a warning, and
those anchors need checking.

| `type` | Fields | Meaning |
|---|---|---|
| `ring` | `center_m` (0,0,0), `finger_axis` (0,0,1), `top_dir` (0,1,0), `inner_diameter_mm`, `ring_size_us`, `band_width_bottom_mm`, `head_height_mm` | The centre is on the finger axis at mid-band. The inner diameter is measured from the mesh and checked against the spec. |
| `stud` | `post_point_m`, `post_dir` (0,0,-1), `facing` (0,0,1), `face_size_mm` | The back of the solder pad, where the ear post goes into the lobe. |
| `drop` | `hang_point_m`, `loop_center_m`, `loop_hole_axis` (0,0,1), `length_below_hang_mm` | The top inside of the loop, where the ear wire passes. The drop swings about this point. |
| `pendant` | `bail_point_m`, `bail_center_m`, `bail_hole_axis` (1,0,0), `bail_hole_d_mm`, `drop_below_bail_mm` | The top inside of the bail, where the chain rests. The chain runs along x through the hole. |
| `station` | `loop_points_m` [left, right], `loop_centers_m`, `loop_hole_axis` (0,0,1), `loop_hole_d_mm` | The outer inside edge of each side loop, where the jump rings and chain attach. Used for anklets, chain bracelets and station necklaces. |
| `wrapped` (cuff or bangle) | `wrist_axis` (0,0,1), `top_dir`, `closed`, `inner_semi_axes_mm {across, top_bottom}`, `inner_perimeter_mm`, `width_along_axis_mm`, `opening_dir`, `opening_gap_mm` | `across` lies along X, which is radial to ulnar when worn; `top_bottom` lies along Y. The perimeter is the full inner ellipse, gap included. A cuff is sized as wrist plus about 12 mm. |
| `tiara` | `head_front_arc_radius_mm` (78), `arc_center_m` (0,0,-0.078), `bottom_center_m` (0,0,0), `up`, `front`, `span_angle_deg`, `span_arc_mm`, `height_mm`, `mounting_loops_below_mm` | `bottom_center` is the inner face of the bottom rail at the middle. The tiara follows a circle of that radius around `arc_center`. |

## 4. Camera try-on with MediaPipe (recommended approach)

Use **MediaPipe Tasks Vision for the web** (`@mediapipe/tasks-vision`): `HandLandmarker`, `FaceLandmarker` and
`PoseLandmarker`, in `runningMode: 'VIDEO'`. They run on the device (WASM or WebGL). Keep the video frames on the device:
nothing needs uploading, and the page should say so. Label the view a *preview*: the scaling below is approximate.

**What MediaPipe gives you:**
- **Hands:** 21 landmarks per hand. `landmarks` are normalised image coordinates: x and y run from 0 to 1 across the frame, and z is relative depth with the wrist as origin, on roughly the same scale as x. `worldLandmarks` are in metres, with the origin near the hand's centre (model estimates). `handedness` is also returned.
- **Face:** 478 landmarks: 468 face-mesh points plus 10 iris points. The facial transformation matrix (pose) is returned with `outputFacialTransformationMatrixes: true`.
- **Pose:** 33 landmarks, including 7 and 8 (left and right ear) and 11 and 12 (left and right shoulder).

**Overlay setup.** Draw three.js on a transparent canvas over the mirrored video. Use an orthographic camera in
pixel units: x right, y up, origin at the centre. A landmark maps to pixels as
`X = (x - 0.5) * W`, `Y = (0.5 - y) * H`, with depth `Z = -z * W` (an approximation). The model is in metres, so each
frame scale it by **`s = px_per_m`**, a pixels-per-metre figure at the jewellery's depth, which each type below estimates.
If the video is mirrored, mirror the x coordinate (`X = (0.5 - x) * W`), not the model, so the piece the shopper
sees is not flipped. Smooth every pose with a one-euro or exponential filter over a few frames, or it jitters.

### Rings: HandLandmarker
- **Landmarks:** ring finger 13 (MCP knuckle), 14 (PIP), 15 (DIP) and 16 (tip). For scale use 5 (index MCP), 17 (pinky MCP) and 0 (wrist).
- **Position:** `P = P13 + t·(P14 − P13)`, with t ≈ 0.35, which puts the ring on the base of the finger. t is a heuristic: **tune it on real photos**.
- **Scale:** `s = |P5 − P17|_px / |W5 − W17|_m`, where P is image pixels and W is `worldLandmarks` in metres. The
  palm width is more stable than one finger bone. The ring then shows at its **true size**: `inner_diameter_mm`
  (16.51 for US 6) becomes `0.01651·s` pixels. A shopper with a thicker finger sees it too small, which is honest
  and doubles as a size hint. Don't stretch it to fit the finger, because that would misstate the size.
- **Orientation:** align the model's `finger_axis` (+Z) with `normalize(W14 − W13)`, and its `top_dir` (+Y) with the
  back of the hand: `n = normalize(cross(W5 − W0, W17 − W0))`, with the sign flipped by `handedness`. Check that the sign puts
  the head on the back of the hand for both hands (**unverified sign**). Then orthogonalise: `top = normalize(n − (n·axis)·axis)`.
  Build the basis `(cross(top, axis), top, axis)`.
- **Occlusion:** add a depth-only cylinder (`colorWrite: false`, `renderOrder: -1`) along the finger axis with
  radius `inner_diameter/2` and a length of about 25 mm, centred on P. It hides the back of the band behind the finger.

### Earrings: FaceLandmarker, plus PoseLandmarker if you want it
- **Scale from the iris:** points 468 to 472 are one iris (468 is its centre, 469 to 472 its edge) and 473 to 477 are the other.
  Take the iris diameter in pixels as the mean of `|P469 − P471|` and `|P470 − P472|` (which pair is horizontal is **unverified**), averaged
  over both eyes. Then `s = iris_px / 0.0117`. The human iris is about 11.7 ± 0.5 mm across, the figure MediaPipe's
  iris work uses, so expect a few percent error.
- **Ear lobes are not in the face mesh.** The closest points are the face-oval extremes at the ear line, **234 and 454**.
  Two ways to estimate a lobe:
  - **(a)** Lobe ≈ `P234` (or `P454`) + `k·(P152 − P10)`, where 10 is the forehead top centre and 152 the chin, with k ≈ 0.12.
  - **(b)** Pose landmarks 7 and 8 give the ear centre; the lobe is about 10 to 15 mm below it (`× s`).

  **Both offsets are unverified heuristics: calibrate them on a set of photos** before you trust them. The person's left and
  right are mirrored in a selfie view.
- **Studs:** put `post_point_m` on the lobe. Turn the earring so `facing` (+Z) points out of the side of the head:
  take the head's lateral axis from the facial transformation matrix's rotation, or near frontal, just face the camera with the head's yaw.
  Hide a stud whose lobe is turned away (|yaw| above about 35° for that side).
- **Drops:** put `hang_point_m` on the lobe and keep the piece's +Y pointing up the screen (gravity) whatever the head's roll.
  Optionally add a damped pendulum swing about `loop_hole_axis`.
- **Pairs:** use the **same** model on both ears, not a mirrored copy. Both castings are identical, so a mirror would show a piece we don't make.

### Pendants and station necklaces: FaceLandmarker plus PoseLandmarker
- **Landmarks:** shoulders from Pose (11 and 12, the person's left and right); chin from the face mesh (152); scale `s` from the iris, as above.
- **Neck base:** the suprasternal notch is roughly `mid(11, 12)` moved up by about 0.15·|P11 − P12| (**heuristic, tune**).
  Jewellery size charts put a 16 in chain at about the collarbone and an 18 in chain a little below it, so place
  `bail_point_m` (pendant) or the centre of `loop_points_m` (station) about 20 mm (16 in) or 45 mm (18 in) below
  the notch, times `s`. These are **approximate; tune them by eye**.
- **The chain is not in the GLB.** Draw it as a thin metal-coloured `TubeGeometry` (about 1 mm in diameter, times `s`) along a curve
  from each side of the neck, roughly below 132 and 361 on the jaw line or at the base of the neck, down to the bail (pendant) or to each of the
  `loop_points_m` (station). Use the same metal material, so the colour swap covers the chain.
- **Orientation:** facing the camera, with roll taken from the shoulder line.

### Tiaras: FaceLandmarker
- **Landmarks:** forehead top centre **10**, which lies near the hairline; scale `s` from the iris; head rotation from the facial
  transformation matrix.
- **Position and pose:** put `bottom_center_m` about 15 to 25 mm (times `s`) above P10, along the face's up axis
  (**heuristic: depends on the hairline and how the tiara is worn**). Rotate so `front` (+Z) points along the face's forward
  direction and `up` (+Y) along its up direction.
- **Occlusion:** put a depth-only sphere (or ellipsoid) of radius `head_front_arc_radius_mm − 2` (times `s`) centred at
  `arc_center_m`, so the ends of the arc go behind the head.
- **Units unverified:** the facial transformation matrix is defined against MediaPipe's canonical face model (in
  centimetres, **unverified**), with a perspective camera. If you use it for full 3D placement instead of the 2D overlay,
  match its camera assumptions; otherwise use only its rotation.

### Cuffs and bangles: HandLandmarker
- **Axis and position:** the forearm axis runs from the hand towards the elbow, roughly `normalize(W0 − W9)`. Put the centre at
  `P0 + 0.25·(P0 − P9)`, just above the wrist crease (**heuristic**). Align `wrist_axis` with that direction,
  the `across` semi-axis (X) with the palm width direction (5→17), and `top_dir` with the back of the hand (the same `n` as for rings).
- **Scale:** the same palm `s` as for rings. Show the piece at true size, as for rings.
- **Occlusion:** an elliptic depth-only cylinder with semi-axes `inner_semi_axes_mm` (across, top_bottom) along the axis.

## 5. What the store has to do

1. Run `export_web3d.py` after each build, upload `web3d/*.glb` and `*.anchors.json`, and link them from the product (for example `model: "web3d/<slug>.glb"`).
2. Load the model with three.js `GLTFLoader` (tested with r170; `KHR_mesh_quantization` support dates from late 2019, about r111, **unverified exact release**), give it an environment map, and swap the metal colour with the table above.
3. Draw chains for necklaces, anklets and chain bracelets, and ear wires or posts if wanted. They are stock findings, not in the GLB.
4. For try-on, run MediaPipe on the device and place each type by its anchors as above. Calibrate the heuristics marked **unverified** or **tune** on real photos before launch.
5. Ask for camera permission only when the shopper taps "Try on", and say that frames stay on the device. Label sizes as approximate.
6. For "view in your room" AR (`<model-viewer ar>`), Android Scene Viewer and iOS Quick Look are separate paths. Quick Look needs USDZ, which this exporter does not write. Whether `<model-viewer>`'s on-the-fly USDZ conversion and Scene Viewer handle the quantised GLB is **unverified**: test on devices, or export a float copy (not implemented).

## Test results (2026-12-01)

Built with `build.py`, exported with the defaults, then loaded back in three.js r170 (headless Chromium) and
rendered from the front, side and top with the anchors drawn as dots. `Box3.setFromObject` matched `bounds_m`
in every case.

| Design | Type | Triangles (metal + stones, from source metal) | GLB | Size in scene (mm) | Key anchor | Visual check |
|---|---|---|---|---|---|---|
| s00-ring-statement | ring | 23,904 + 96 (118,190) | 339 KB | 19.7 × 22.9 × 9.4 | inner Ø 16.51 mm (spec 16.51) | clean; head at +Y, hole along Z; yellow swap correct |
| s00-studs | stud | 14,518 + 96 (57,206) | 214 KB | 5.8 × 6.0 × 2.8 | post point at the back-most metal (the stone seat), 1.15 mm behind the base plane | petal creases visible when filling the screen; the source shows the same texture |
| s00-pendant | pendant | 23,904 + 96 (75,872) | 347 KB | 9.6 × 16.0 × 5.1 | bail hole 2.1 mm, fit 1.0 | clean; bail at top, hole along X |
| s00-cuff-garland | cuff | 20,148 + 672 (513,424) | 390 KB | 65.2 × 54.7 × 12.3 | inner perimeter 177.0 mm (6.5 in wrist + 12), gap 29.9 mm at −Y | clean at catalogue zoom; florets soften close up |
| s00-tiara | tiara | 18,966 + 1,440 (824,082) | 376 KB | 117.6 × 21.9 × 29.2 | arc radius 78 mm, centre (0, 0, −0.078) | arc and anchors right; at 4–5× zoom the 6 mm florets look crumpled: use the hi level for close-ups |
| s00-drops | drop | 23,904 + 96 (64,556) | 349 KB | | hang point, fit 1.0 | not rendered |
| s00-anklet | station | 17,800 + 192 (39,822) | 278 KB | | two loop points, hole 1.3 mm, fit 0.96 | not rendered |

The cuff and tiara stop near 20,000 triangles because of the 400 KB cap, not the triangle budget.

## Limits

- **Close-up detail:** 20,000 to 24,000 triangles keeps silhouettes and stones well at catalogue zoom. Tiaras and big cuffs
  (300,000 to 800,000 source triangles) lose fine petal relief when zoomed in. For a close-up viewer, export a second level with
  `--tris 60000 --max-kb 1200 --out web3d/hi`.
- **Size cap:** when a piece's crease splits push it over `--max-kb`, the exporter lowers the triangle budget, down to a floor of 6,000 (a piece still over the cap at the floor is written anyway).
- **Decimation is the bottleneck, not the shading:** quadric collapse with gentler settings stalls far above the target (the tiara stopped at 53,000 to 210,000 triangles), so close-up quality needs a bigger budget, not a different setting.
- **Studs and other small pieces:** the 0.04 mm weld alone brings them under budget, so they are not decimated further.
- **Stone colours:** these come from `render/jobs/<slug>_st_<colour>.stl`, which `build.py` writes. If those files are missing, all stones take the first colour in `spec.json`.
- **Loop and bail anchors:** these use the default sizes of the `pieces.py` builders (read through `inspect`), checked against the mesh with `fit`.
  No current design overrides them. A design that passes a non-default `bail_r` or `loop_r`, or builds its own loops, would show a low `fit` and a warning.
- **Units:** the anchors are in the GLB frame in metres; the `*_mm` values are millimetres.
