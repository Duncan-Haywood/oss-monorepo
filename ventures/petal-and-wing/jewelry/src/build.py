"""Build every design: STL (with gems / no gems / stones), spec JSON, render jobs."""
import json, os, sys, time, traceback
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import trimesh

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
RJ = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'render', 'jobs')


def export(m, path):
    mg = m.to_mesh()
    trimesh.Trimesh(np.asarray(mg.vert_properties)[:, :3], np.asarray(mg.tri_verts), process=False).export(path)


def thin_check(m, n=1500):
    """approximate metal thickness. Rays go inward from surface samples; any reading under 0.5 mm is
    re-tested with 4 tilted rays and the median kept (removes glancing-ray false alarms).
    Returns [p0.5, p5, fraction of surface under 0.5 mm]."""
    mg = m.to_mesh()
    tm = trimesh.Trimesh(np.asarray(mg.vert_properties)[:, :3], np.asarray(mg.tri_verts), process=False)
    pts, fi = trimesh.sample.sample_surface(tm, n, seed=1)
    nrm = tm.face_normals[fi]

    def shoot(p, d):
        h = [x.distance * 8 for x in m.ray_cast((p - d * 0.003).tolist(), (p - d * 8).tolist()) if x.distance > 0.0003]
        return h[0] if h else 9.0
    ds = []
    for p, q in zip(pts, nrm):
        t = shoot(p, q)
        if t < 0.5:
            a = np.cross(q, [0, 0, 1.0])
            if np.linalg.norm(a) < 1e-3:
                a = np.cross(q, [1.0, 0, 0])
            a /= np.linalg.norm(a); b = np.cross(q, a)
            vals = [t] + [shoot(p, (q * 0.94 + v * 0.34) / np.linalg.norm(q * 0.94 + v * 0.34)) for v in (a, -a, b, -b)]
            t = float(np.median(vals))
        ds.append(t)
    ds = np.array(ds)
    return [round(float(np.percentile(ds, 0.5)), 2), round(float(np.percentile(ds, 5)), 2), round(float((ds < 0.5).mean()), 3)]


def top_height(metal, piece):
    """how far the piece stands off the finger (max radial extent minus inner radius), rings only."""
    if getattr(piece, 'Ri', None) is None:
        return None
    V = np.asarray(metal.to_mesh().vert_properties)[:, :3]
    return round(float(np.hypot(V[:, 0], V[:, 2]).max() - piece.Ri), 2)


def effective_setting(seat):
    import jlib
    k = seat.kind
    if not getattr(seat, 'shape_name', None) and seat.d < jlib.SMALL_STONE and k in ('cup', 'bezel', 'prong4', 'prong6'):
        return 'bead'
    return 'prong' if k.startswith('prong') else k


def build_one(args):
    idx, entry_slug = args
    import catalog
    e = catalog.load_all()[entry_slug]
    tag = e['slug']
    d = os.path.join(OUT, tag)
    os.makedirs(d, exist_ok=True)
    import glob as _g
    for old in _g.glob(os.path.join(RJ, f"{tag}_st_*.stl")) + _g.glob(os.path.join(d, '*.stl')):
        os.remove(old)  # stale stones from earlier builds would otherwise still render
    t0 = time.time()
    try:
        piece = e['fn']()
        out = {}
        for gems in (True, False):
            metal, stones = piece.build(gems)
            name = f"{tag}_{'with-gems' if gems else 'no-gems'}.stl"
            export(metal, os.path.join(d, name))
            bb = metal.bounding_box()
            out['gems' if gems else 'nogems'] = dict(
                file=name, grams_925=round(metal.volume() * 10.36 / 1000, 2), volume_mm3=round(metal.volume(), 1),
                area_mm2=round(metal.surface_area(), 1),
                bbox_mm=[round(bb[i + 3] - bb[i], 1) for i in range(3)], triangles=metal.num_tri(),
                parts=len(metal.decompose()), top_height_mm=top_height(metal, piece), bridges_mm=getattr(piece,'bridges',[]), thin_p1_p5_mm=thin_check(metal))
            if gems:
                import jlib
                stone_list = Counter()
                by_color = {}
                for st, seat in stones:
                    key = (seat.shape_name if getattr(seat, 'shape_name', None) else 'round', seat.size_label(), seat.color,
                           effective_setting(seat))
                    stone_list[key] += 1
                    by_color.setdefault(seat.color, []).append(st)
                if stones:
                    export(jlib.union([s for s, _ in stones]), os.path.join(d, f"{tag}_stones-reference.stl"))
                for c, ss in by_color.items():
                    export(jlib.union(ss), os.path.join(RJ, f"{tag}_st_{c}.stl"))
                out['stones'] = [dict(shape=k[0], size_mm=k[1], color=k[2], setting=k[3], qty=v)
                                 for k, v in sorted(stone_list.items())]
                out['stone_colors'] = list(by_color)
                export(metal, os.path.join(RJ, f"{tag}_metal_g.stl"))
            else:
                export(metal, os.path.join(RJ, f"{tag}_metal_n.stl"))
        spec = dict(id=tag, source=e.get('source'), title=e['title'], kind=e['kind'], description=e['blurb'],
                    set=e.get('set'), bom=e.get('bom', []), cast_qty=e.get('cast_qty', 1),
                    ring_size_us=6.0 if e['kind'] == 'ring' else None,
                    inner_d_mm=round(11.63 + 0.8128 * 6, 2) if e['kind'] == 'ring' else None,
                    units='mm', metal='sterling silver 925', **out, build_s=round(time.time() - t0, 1))
        json.dump(spec, open(os.path.join(d, 'spec.json'), 'w'), indent=1)
        return tag, 'ok', time.time() - t0
    except Exception as ex:
        traceback.print_exc()
        return tag, f'FAIL {ex}', time.time() - t0


if __name__ == '__main__':
    import catalog
    os.makedirs(OUT, exist_ok=True); os.makedirs(RJ, exist_ok=True)
    only = sys.argv[1:]
    cat = catalog.load_all()
    jobs = [(i + 1, s) for i, s in enumerate(cat) if not only or s in only]
    print(len(cat), 'designs;', len(jobs), 'to build', flush=True)
    with ProcessPoolExecutor(max_workers=int(os.environ.get("JW_WORKERS","2"))) as ex:
        for tag, st, dt in ex.map(build_one, jobs):
            print(f'{tag:45s} {st} {dt:.1f}s', flush=True)
