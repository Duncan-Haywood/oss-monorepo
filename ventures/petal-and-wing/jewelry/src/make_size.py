"""Rebuild one ring at another US size:  python3 make_size.py <slug> <us_size>

Needs Python 3.10+ and:  pip install manifold3d trimesh shapely numpy scipy
Writes <slug>_US<size>_with-gems.stl and _no-gems.stl in the current folder.
Bracelets ignore the size (edit ax/az in the design for other wrist sizes).
"""
import sys, inspect
import numpy as np
import trimesh
import catalog


def export(m, path):
    mg = m.to_mesh()
    trimesh.Trimesh(np.asarray(mg.vert_properties)[:, :3], np.asarray(mg.tri_verts), process=False).export(path)


def main():
    slug, size = sys.argv[1], float(sys.argv[2])
    e = catalog.load_all()[slug]
    fn = e['fn']
    piece = fn(size) if 'size' in inspect.signature(fn).parameters else fn()
    for gems in (True, False):
        metal, _ = piece.build(gems)
        out = f"{slug}_US{size:g}_{'with-gems' if gems else 'no-gems'}.stl"
        export(metal, out)
        print(out, round(metal.volume() * 10.36 / 1000, 2), 'g sterling')


if __name__ == '__main__':
    main()
