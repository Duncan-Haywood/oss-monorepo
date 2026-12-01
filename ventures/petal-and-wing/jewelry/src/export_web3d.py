#!/usr/bin/env python3
"""Web 3D export for the storefront: a light GLB per design plus try-on anchor data.

    python3 export_web3d.py <slug> [<slug> ...]      # after build.py / jtool.py check <slug>
    python3 export_web3d.py --all                    # every design with an out/<slug>/spec.json
    options: --tris 24000  --max-kb 400  --no-gems  --out web3d

Writes web3d/<slug>.glb and web3d/<slug>.anchors.json (see ../AR_TRYON.md for how the store uses them).

GLB contents
  * node "metal"  -> mesh "metal",  one primitive, material "metal" (sterling by default)
  * node "stones" -> mesh "stones", one primitive per stone colour, materials "stone_<colour>"
  * units: metres in scene space. Vertex positions are int16 on a 10 micron grid (KHR_mesh_quantization,
    supported by three.js GLTFLoader); the 1e-5 scale sits on the "metal"/"stones" nodes. Normals are int8.
  * scene extras = the anchors JSON (three.js puts it in gltf.scene.userData).

Pose (GLB scene frame, the same for every type): +Y up, +Z towards the viewer.
  * flat pieces (earrings, pendants, stations) keep the CAD frame of pieces.py: front +Z, top/bail +Y.
  * rings, cuffs, bangles: CAD finger/wrist axis Y, top +Z  -> rotated -90 deg about X: top +Y, axis along Z.
  * tiara: CAD front -Y, up +Z                               -> same rotation: front +Z, up +Y.
Decimation: quadric edge collapse (pip install fast-simplification; trimesh>=4 uses the same package).
"""
import argparse, glob, inspect, json, math, os, struct, sys
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
RJ = os.path.join(HERE, 'render', 'jobs')

# same palette the renders and jlib.STONE_COLORS use (sRGB hex)
STONE_HEX = {'white': '#f4f6ff', 'pink': '#ff8fc0', 'blush': '#ffc4d8', 'lavender': '#c8a6ff', 'aqua': '#8fe3ff',
             'peach': '#ffc39a', 'mint': '#a8f0c8', 'ruby': '#e0245e', 'sapphire': '#4a6dff',
             'champagne': '#f2d9a6', 'yellow': '#ffe066'}
# linear-RGB base colours for metallic PBR (approximate; see AR_TRYON.md)
METAL_PBR = {'silver': dict(color=[0.96, 0.95, 0.93], roughness=0.18),
             'yellow': dict(color=[1.00, 0.77, 0.37], roughness=0.20),
             'rose': dict(color=[0.98, 0.66, 0.53], roughness=0.20),
             'white': dict(color=[0.86, 0.86, 0.84], roughness=0.16)}
ROT_X_M90 = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # (x, y, z) -> (x, z, -y)
GRID_M = 1e-5  # metres per stored position unit (10 micron)


def srgb_hex_to_linear(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).round(4).tolist()


def builder_defaults():
    """Loop/bail sizes from the pieces.py builders (falls back to the values they had on 2026-12-01)."""
    d = dict(bail_r=1.6, bail_minor=0.55, loop_r=1.1, loop_minor=0.45, drop_r=1.05, drop_minor=0.45,
             head_r=78.0)
    try:
        sys.path.insert(0, HERE)
        import pieces
        d['bail_r'] = inspect.signature(pieces.pendant).parameters['bail_r'].default
        d['loop_r'] = inspect.signature(pieces.station).parameters['loop_r'].default
        d['head_r'] = pieces.SIZES['head_front_r']
    except Exception as ex:  # geometry checks below still verify the loops are where we think
        print('  (pieces.py not importable, using recorded defaults:', ex, ')')
    return d


# ------------------------------------------------------------------ classification and anchors (CAD frame, mm)

def piece_type(spec):
    kind, slug = spec['kind'], spec['id']
    items = {b['item'] for b in spec.get('bom', [])}
    if kind == 'ring':
        return 'ring'
    if kind == 'tiara':
        return 'tiara'
    if kind == 'earrings':
        return 'drop' if 'ear_wire_pair' in items else 'stud'
    if kind == 'anklet' or 'chain_bracelet_7in' in items or 'station' in slug:
        return 'station'
    if kind == 'necklace':
        return 'pendant'
    return 'wrapped'  # cuff or bangle around the wrist (CAD axis Y)


def torus_fit(mesh, center, axis, R, r):
    """fraction of points on a torus core circle that sit ~r deep inside the metal (1.0 = loop is there)."""
    a = np.asarray(axis, float); a /= np.linalg.norm(a)
    u = np.cross(a, [1, 0, 0] if abs(a[0]) < 0.9 else [0, 1, 0]); u /= np.linalg.norm(u)
    v = np.cross(a, u)
    t = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    pts = np.asarray(center) + R * (np.outer(np.cos(t), u) + np.outer(np.sin(t), v))
    with np.errstate(divide='ignore', invalid='ignore'):
        sd = trimesh.proximity.signed_distance(mesh, pts)  # + inside
    return round(float(np.mean(np.abs(sd - r) < 0.25)), 2)


def inner_contour(V, n_bins=360):
    """per-angle minimum radius in the XZ plane (around the CAD Y axis). Returns angles, radii (nan = no metal)."""
    ang = np.arctan2(V[:, 2], V[:, 0])
    r = np.hypot(V[:, 0], V[:, 2])
    b = ((ang + np.pi) / (2 * np.pi) * n_bins).astype(int) % n_bins
    rmin = np.full(n_bins, np.inf)
    np.minimum.at(rmin, b, r)
    centres = (np.arange(n_bins) + 0.5) / n_bins * 2 * np.pi - np.pi
    rmin[~np.isfinite(rmin)] = np.nan
    return centres, rmin


def ramanujan(a, b):
    h = ((a - b) / (a + b)) ** 2
    return math.pi * (a + b) * (1 + 3 * h / (10 + math.sqrt(4 - 3 * h)))


def anchors_cad(ptype, mesh, spec, D):
    """type-specific anchors in the CAD frame (mm). Points are 3-vectors; dirs unit vectors."""
    V = mesh.vertices
    lo, hi = V.min(0), V.max(0)
    A = {}
    if ptype == 'ring':
        _, rmin = inner_contour(V, 180)
        ri = float(np.nanmedian(rmin))
        bottom = V[V[:, 2] < -0.8 * ri]
        A.update(center=[0, 0, 0], finger_axis=[0, 1, 0], top_dir=[0, 0, 1],
                 inner_diameter_mm=round(2 * ri, 2), inner_diameter_spec_mm=spec.get('inner_d_mm'),
                 ring_size_us=spec.get('ring_size_us'),
                 band_width_bottom_mm=round(float(np.ptp(bottom[:, 1])), 2) if len(bottom) else None,
                 head_height_mm=spec.get('gems', {}).get('top_height_mm'),
                 note='finger_axis is a line (either sign). The centre is on the finger axis, mid-band.')
    elif ptype == 'wrapped':
        ang, rmin = inner_contour(V, 360)
        med = np.nanmedian(rmin)
        band = np.isfinite(rmin) & (rmin < med * 1.25)
        x, z = rmin[band] * np.cos(ang[band]), rmin[band] * np.sin(ang[band])
        sol = np.linalg.lstsq(np.stack([x ** 2, z ** 2], 1), np.ones(len(x)), rcond=None)[0]
        a, b = 1 / math.sqrt(sol[0]), 1 / math.sqrt(sol[1])
        gap_bins = np.where(~band)[0]
        closed = len(gap_bins) < 3
        A.update(center=[0, 0, 0], wrist_axis=[0, 1, 0], top_dir=[0, 0, 1], closed=bool(closed),
                 inner_semi_axes_mm=dict(across=round(a, 2), top_bottom=round(b, 2)),
                 inner_perimeter_mm=round(ramanujan(a, b), 1),
                 width_along_axis_mm=round(float(np.ptp(V[:, 1])), 2))
        if not closed:
            ga = ang[gap_bins]
            mid = math.atan2(np.sin(ga).mean(), np.cos(ga).mean())
            span = (len(gap_bins) / 360) * 2 * math.pi
            e1, e2 = mid - span / 2, mid + span / 2
            p1 = np.array([a * math.cos(e1), b * math.sin(e1)]); p2 = np.array([a * math.cos(e2), b * math.sin(e2)])
            A.update(opening_dir=[round(math.cos(mid), 3), 0, round(math.sin(mid), 3)],
                     opening_gap_mm=round(float(np.linalg.norm(p1 - p2)), 1))
        A['note'] = ('inner_perimeter_mm is the full inner ellipse (gap included), the number the cuff is sized by: '
                     'wrist circumference + ~12 mm ease.')
    elif ptype == 'tiara':
        R = D['head_r']
        a = np.arctan2(V[:, 0], R - V[:, 1])
        span = float(np.ptp(a))
        A.update(head_front_arc_radius_mm=R, arc_center=[0, R, 0], bottom_center=[0, 0, 0],
                 up=[0, 0, 1], front=[0, -1, 0], span_angle_deg=round(math.degrees(span), 1),
                 span_arc_mm=round(span * R, 1), height_mm=round(float(hi[2]), 1),
                 mounting_loops_below_mm=round(float(-lo[2]), 1),
                 note='arc_center is the centre of the head-front circle the tiara follows (radius above), at '
                      'the height of the bottom rail; bottom_center is the inner face of the rail at the middle.')
    elif ptype == 'pendant':
        R, r = D['bail_r'], D['bail_minor']
        cy = hi[1] - R - r
        cz = R * 0.55
        c = [0.0, float(cy), float(cz)]
        A.update(bail_point=[0.0, float(cy + R - r), float(cz)], bail_center=c, bail_hole_axis=[1, 0, 0],
                 bail_hole_d_mm=round(2 * (R - r), 2), facing=[0, 0, 1], up=[0, 1, 0],
                 drop_below_bail_mm=round(float(cy + R - r - lo[1]), 1), fit=torus_fit(mesh, c, [1, 0, 0], R, r),
                 note='bail_point is the top inside of the bail hole, where the chain rests; the pendant hangs from it.')
    elif ptype == 'station':
        R, r = D['loop_r'], D['loop_minor']
        dx = float(max(-lo[0], hi[0]) - R - r)
        cs = [[-dx, 0.0, 0.5], [dx, 0.0, 0.5]]
        A.update(loop_centers=cs, loop_points=[[-dx - (R - r), 0.0, 0.5], [dx + (R - r), 0.0, 0.5]],
                 loop_hole_axis=[0, 0, 1], loop_hole_d_mm=round(2 * (R - r), 2), facing=[0, 0, 1], up=[0, 1, 0],
                 fit=min(torus_fit(mesh, c, [0, 0, 1], R, r) for c in cs),
                 note='loop_points are the outer inside edges of the two loops, where the jump rings pull; the chain '
                      'continues from each side.')
    elif ptype == 'drop':
        R, r = D['drop_r'], D['drop_minor']
        cy = float(hi[1] - R - r)
        c = [0.0, cy, 0.5]
        A.update(hang_point=[0.0, cy + R - r, 0.5], loop_center=c, loop_hole_axis=[0, 0, 1],
                 facing=[0, 0, 1], up=[0, 1, 0], length_below_hang_mm=round(float(cy + R - r - lo[1]), 1),
                 fit=torus_fit(mesh, c, [0, 0, 1], R, r),
                 note='hang_point is the top inside of the loop; the ear wire passes through it and the drop swings '
                      'about it (hole along +Z, so it swings in the face plane).')
    elif ptype == 'stud':
        pad = V[V[:, 2] < lo[2] + 0.25]
        cx, cy = pad[:, 0].mean(), pad[:, 1].mean()
        A.update(post_point=[float(cx), float(cy), float(lo[2])], post_dir=[0, 0, -1], facing=[0, 0, 1], up=[0, 1, 0],
                 face_size_mm=dict(width=round(float(np.ptp(V[:, 0])), 1), height=round(float(np.ptp(V[:, 1])), 1)),
                 note='post_point is the back-most metal at the centre of the solder pad (on s00-studs, the stone '
                      'seat behind the pad), where the stock ear post goes; post_dir points into the ear lobe, '
                      'facing points out of it.')
    return A


def to_glb_frame(A, R):
    """rotate vectors/points in an anchors dict and convert points mm -> m."""
    out = {}
    for k, v in A.items():
        if isinstance(v, list) and v and isinstance(v[0], list):
            out[k + ('_m' if 'point' in k or 'center' in k else '')] = [
                (R @ np.array(p) / 1000).round(6).tolist() for p in v]
        elif isinstance(v, list) and len(v) == 3 and all(isinstance(t, (int, float)) for t in v):
            p = R @ np.array(v, float)
            if k.endswith(('point', 'center')):
                out[k + '_m'] = (p / 1000).round(6).tolist()
            else:
                if k.endswith('axis') and p[np.argmax(np.abs(p))] < 0:
                    p = -p  # an axis is a line: report it pointing the positive way
                out[k] = (p + 0.0).round(4).tolist()
        else:
            out[k] = v
    return out


# ------------------------------------------------------------------ mesh processing

def load_stones(slug, spec, gems):
    if not gems:
        return {}
    res = {}
    for f in sorted(glob.glob(os.path.join(RJ, f'{slug}_st_*.stl'))):
        res[f.rsplit('_st_', 1)[1][:-4]] = trimesh.load(f, force='mesh')
    ref = os.path.join(OUT, slug, f'{slug}_stones-reference.stl')
    if not res and os.path.exists(ref):  # per-colour files missing: one material in the first colour
        cols = spec.get('stone_colors') or ['white']
        res[cols[0]] = trimesh.load(ref, force='mesh')
        print(f'  stones: per-colour files missing, all stones as {cols[0]}')
    return res


def weld(m, cell=0.04):
    """vertex clustering on a `cell` mm grid. The CSG output is full of zero-length edges and needle
    triangles (1% of triangles have a smallest angle under 0.01 deg) that quadric decimation refuses to
    collapse, so it stalls at ~60% of the input; welding them first lets it reach any target."""
    key = np.round(m.vertices / cell).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    V = np.zeros((inv.max() + 1, 3))
    np.add.at(V, inv, m.vertices)
    V /= np.bincount(inv)[:, None]
    F = inv[m.faces]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return trimesh.Trimesh(V, F, process=True)


def decimate(m, target, cell=0.04):
    """quadric edge collapse (fast-simplification) to about `target` triangles. Each pass welds first; when
    the collapse stalls above target (needle triangles again), the weld cell doubles, up to 1.28 mm (only non-manifold sources need that)."""
    if len(m.faces) <= target:
        return m
    import fast_simplification as fs
    out = m
    while True:
        out = weld(out, cell)
        if len(out.faces) > target:
            v, f = fs.simplify(out.vertices, out.faces, target_count=int(target), agg=7)
            out = trimesh.Trimesh(v, f, process=True)
            out.remove_unreferenced_vertices()
        if len(out.faces) <= target * 1.05 or cell >= 1.28:
            return out
        cell *= 2


def clean(m):
    """drop zero-area faces (decimation leaves a few; they would get zero normals)."""
    m = m.copy()
    m.update_faces(m.nondegenerate_faces(height=1e-7))
    m.remove_unreferenced_vertices()
    return m


def shade(m, crease_deg):
    """per-corner normals with hard edges above crease_deg (auto-smooth, as in Blender): each face corner
    averages the normals of the faces round its vertex that lie within crease_deg of its own face, weighted by
    area x corner angle; vertices are then split wherever their corners disagree. (trimesh.graph.smooth_shade
    smooths whole connected patches instead, which streaks on the sliver triangles CSG output is full of.)"""
    m = clean(m)
    if crease_deg <= 0:
        return _flat(m)
    F, FN = m.faces, m.face_normals
    w = m.area_faces[:, None] * trimesh.triangles.angles(m.triangles)  # (n, 3) per-corner weight
    vc, fc = F.ravel(), np.repeat(np.arange(len(F)), 3)
    wc = w.ravel()
    order = np.argsort(vc, kind='stable')
    cnt = np.bincount(vc, minlength=len(m.vertices))
    start = np.concatenate([[0], np.cumsum(cnt)[:-1]])
    k = cnt[vc[order]]                                    # group size for each sorted corner
    a = np.repeat(order, k)                               # corner
    b = order[np.repeat(start[vc[order]], k) + (np.arange(k.sum()) - np.repeat(np.cumsum(k) - k, k))]
    ok = np.einsum('ij,ij->i', FN[fc[a]], FN[fc[b]]) >= math.cos(math.radians(crease_deg))
    acc = np.zeros((len(vc), 3))
    np.add.at(acc, a[ok], FN[fc[b[ok]]] * wc[b[ok], None])
    acc = np.where(np.linalg.norm(acc, axis=1, keepdims=True) > 1e-12, acc, FN[fc])
    CN = acc / np.linalg.norm(acc, axis=1, keepdims=True)
    key = np.concatenate([vc[:, None], np.round(CN * 1000).astype(np.int64)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return m.vertices[vc[first]], inv.ravel().reshape(-1, 3), CN[first]


def _flat(m):
    m = clean(m)
    V = m.vertices[m.faces].reshape(-1, 3)
    F = np.arange(len(V)).reshape(-1, 3)
    N = np.repeat(m.face_normals, 3, 0)
    return V, F, N


# ------------------------------------------------------------------ GLB writer

class GLB:
    def __init__(self):
        self.bin = bytearray()
        self.views, self.accessors, self.meshes, self.materials, self.nodes = [], [], [], [], []

    def _view(self, data, target, stride=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(data), target=target)
        if stride:
            v['byteStride'] = stride
        self.bin += data
        self.views.append(v)
        return len(self.views) - 1

    def primitive(self, V_units, F, N, material):
        q = np.round(V_units).astype(np.int16)
        pos = np.zeros((len(q), 4), np.int16); pos[:, :3] = q
        N = np.asarray(N, float)
        L = np.linalg.norm(N, axis=1, keepdims=True)
        N = np.where(L > 1e-6, N / np.maximum(L, 1e-12), [0.0, 1.0, 0.0])  # glTF wants unit normals
        nq = np.round(np.clip(N, -1, 1) * 127).astype(np.int8)
        nrm = np.zeros((len(nq), 4), np.int8); nrm[:, :3] = nq
        idx_t, ct = (np.uint16, 5123) if len(q) < 65535 else (np.uint32, 5125)
        a0 = len(self.accessors)
        self.accessors += [
            dict(bufferView=self._view(pos.tobytes(), 34962, 8), componentType=5122, count=len(q), type='VEC3',
                 min=q.min(0).tolist(), max=q.max(0).tolist()),
            dict(bufferView=self._view(nrm.tobytes(), 34962, 4), componentType=5120, normalized=True, count=len(q),
                 type='VEC3'),
            dict(bufferView=self._view(F.astype(idx_t).tobytes(), 34963), componentType=ct, count=int(F.size),
                 type='SCALAR')]
        return dict(attributes=dict(POSITION=a0, NORMAL=a0 + 1), indices=a0 + 2, material=material, mode=4)

    def material(self, name, color, metallic, roughness):
        self.materials.append(dict(name=name, pbrMetallicRoughness=dict(
            baseColorFactor=list(color) + [1.0], metallicFactor=metallic, roughnessFactor=roughness)))
        return len(self.materials) - 1

    def to_bytes(self, root_name, extras):
        mesh_nodes = []
        for i, m in enumerate(self.meshes):
            self.nodes.append(dict(name=m['name'], mesh=i, scale=[GRID_M] * 3))
            mesh_nodes.append(len(self.nodes) - 1)
        self.nodes.append(dict(name=root_name, children=mesh_nodes))
        doc = dict(asset=dict(version='2.0', generator='petal-and-wing export_web3d.py'),
                   extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'],
                   scene=0, scenes=[dict(name=root_name, nodes=[len(self.nodes) - 1], extras=extras)],
                   nodes=self.nodes, meshes=self.meshes, materials=self.materials, accessors=self.accessors,
                   bufferViews=self.views, buffers=[dict(byteLength=len(self.bin))])
        js = json.dumps(doc, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        while len(self.bin) % 4:
            self.bin.append(0)
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        return (struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(js), b'JSON') + js
                + struct.pack('<I4s', len(self.bin), b'BIN\x00') + bytes(self.bin))


# ------------------------------------------------------------------ main

def build_glb(slug, metal, stones, R, tris, extras_fn):
    """decimate to `tris` (metal + stones) and pack. Returns (glb bytes, triangle counts)."""
    st_tris = sum(len(s.faces) for s in stones.values())
    st_budget = min(st_tris, max(2000, tris // 5))
    metal_d = decimate(metal, tris - st_budget)
    g = GLB()
    metal_key = 'silver'
    mm = g.material('metal', METAL_PBR[metal_key]['color'], 1.0, METAL_PBR[metal_key]['roughness'])
    V, F, N = shade(metal_d, 40)
    g.meshes.append(dict(name='metal', primitives=[g.primitive((V @ R.T) / (GRID_M * 1000), F, N @ R.T, mm)],
                         extras=dict(metal_default=metal_key)))
    st_out, prims = {}, []
    for col, s in stones.items():
        sd = decimate(s, max(12, int(len(s.faces) * st_budget / max(st_tris, 1))))
        V, F, N = _flat(sd)  # faceted stones: one normal per facet
        mi = g.material(f'stone_{col}', srgb_hex_to_linear(STONE_HEX.get(col, '#ffffff')), 0.0, 0.05)
        prims.append(g.primitive((V @ R.T) / (GRID_M * 1000), F, N @ R.T, mi))
        st_out[col] = len(sd.faces)
    if prims:
        g.meshes.append(dict(name='stones', primitives=prims))
    counts = dict(metal=int(len(metal_d.faces)), stones=int(sum(st_out.values())), source_metal=int(len(metal.faces)))
    extras = extras_fn(counts, st_out)
    return g.to_bytes(slug, extras), extras


def export(slug, outdir, tris=24000, gems=True, D=None, max_kb=400):
    D = D or builder_defaults()
    d = os.path.join(OUT, slug)
    spec = json.load(open(os.path.join(d, 'spec.json')))
    metal = trimesh.load(os.path.join(d, f"{slug}_{'with-gems' if gems else 'no-gems'}.stl"), force='mesh')
    stones = load_stones(slug, spec, gems)
    ptype = piece_type(spec)
    R = ROT_X_M90 if ptype in ('ring', 'wrapped', 'tiara') else np.eye(3)
    A = to_glb_frame(anchors_cad(ptype, metal, spec, D), R)
    allv = np.concatenate([metal.vertices] + [s.vertices for s in stones.values()]) @ R.T / 1000

    def extras_fn(counts, st_out):
        return dict(schema=1, slug=slug, title=spec.get('title'), kind=spec['kind'], type=ptype,
                    variant='with-gems' if gems else 'no-gems',
                    units='positions in metres in the GLB scene frame; *_mm values in millimetres',
                    frame=dict(up=[0, 1, 0], front=[0, 0, 1], cad_to_glb=R.astype(int).tolist(),
                               note='glb = cad_to_glb @ cad_mm / 1000. Rings/cuffs/bangles: axis along Z, top +Y. '
                                    'Tiara and flat pieces: front +Z, up +Y.'),
                    bounds_m=dict(min=allv.min(0).round(6).tolist(), max=allv.max(0).round(6).tolist()),
                    meshes=dict(metal='metal', stones='stones' if st_out else None,
                                stone_materials=[f'stone_{c}' for c in st_out]),
                    triangles=counts, anchor=A)

    # size cap: crease splits make bytes per triangle vary (12-22 B), so shrink the budget until it fits
    for _ in range(5):
        data, anchors = build_glb(slug, metal, stones, R, tris, extras_fn)
        if len(data) <= max_kb * 1024 or tris <= 6000:
            break
        tris = max(6000, int(tris * max_kb * 1024 / len(data) * 0.95))
    os.makedirs(outdir, exist_ok=True)
    open(os.path.join(outdir, f'{slug}.glb'), 'wb').write(data)
    anchors['glb_bytes'] = len(data)
    json.dump(anchors, open(os.path.join(outdir, f'{slug}.anchors.json'), 'w'), indent=1)
    return anchors


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('slugs', nargs='*')
    ap.add_argument('--all', action='store_true')
    ap.add_argument('--tris', type=int, default=24000, help='triangle budget, metal + stones')
    ap.add_argument('--max-kb', type=int, default=400, help='GLB size cap; the triangle budget shrinks to meet it')
    ap.add_argument('--no-gems', action='store_true', help='export the no-gems (domed cabochon) variant')
    ap.add_argument('--out', default=os.path.join(HERE, 'web3d'))
    a = ap.parse_args()
    slugs = a.slugs or []
    if a.all:
        slugs = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(os.path.join(OUT, '*', 'spec.json')))
    if not slugs:
        ap.error('give slugs or --all')
    D = builder_defaults()
    bad = 0
    for s in slugs:
        try:
            r = export(s, a.out, a.tris, not a.no_gems, D, a.max_kb)
            fit = r['anchor'].get('fit')
            warn = '' if fit is None or fit >= 0.8 else f'  WARNING loop/bail fit {fit}: check anchors'
            print(f"{s:40s} {r['type']:8s} tris {r['triangles']['metal']}+{r['triangles']['stones']} "
                  f"(from {r['triangles']['source_metal']})  {r['glb_bytes'] / 1024:.0f} KB{warn}", flush=True)
        except Exception as ex:
            bad += 1
            print(f'{s:40s} FAIL {ex}', flush=True)
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
