"""a10 refine: bigger double-layer blossoms (3.5 mm pink, 3 mm lavender) sitting near the top of the bypass."""
from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("_a10_lib", _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a10_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('bypass-two-blossoms', 'Bypass Two Blossoms', blurb='Open bypass wire ending in two double-layer blossoms, pink and lavender stones, that almost touch.')
def build_bypass_two_blossoms(size=6.0):
    p, R, ends = A.bypass_wire('bypass-two-blossoms', size, overlap_deg=28, y_sep=4.4)
    L = Layout()
    ma, sa_ = blossom(3.5, 'prong6', 'pink', 5, 4.0, 3.6, ROUND, 12, layers2=True)
    mb, sb = blossom(3.0, 'prong4', 'lavender', 5, 3.6, 3.2, HEART, 12, layers2=True)
    L.put(ma, sa_, x=ends[0][0], y=ends[0][1], rot=18)
    L.put(mb, sb, x=ends[1][0], y=ends[1][1], rot=-10)
    for x, y, r in [(-0.4, -1.7, -160), (0.6, 1.8, 20)]:
        L.put(leaf(3.6, 2.0, 0.0, 6), x=x, y=y, rot=r)
    L.apply(p, Wrap(R))
    return p
