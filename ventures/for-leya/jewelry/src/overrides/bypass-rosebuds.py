"""a10 refine: two sculpted metal roses (spiralled petals around a furled bud) with leaves; no stones."""
from designs import *
import importlib.util as _iu, os as _os
_s = _iu.spec_from_file_location("_a10_lib", _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "_a10_lib.py"))
A = _iu.module_from_spec(_s); _s.loader.exec_module(A)


@design('bypass-rosebuds', 'Bypass Rosebuds', blurb='Bypass ring ending in two sculpted silver roses with leaves, no stones.')
def build_bypass_rosebuds(size=6.0):
    p, R, ends = A.bypass_wire('bypass-rosebuds', size, overlap_deg=26, y_sep=4.0)
    L = Layout()
    L.put(A.rose(1.15, 1.0), x=ends[0][0], y=ends[0][1], rot=10)
    L.put(A.rose(0.95, 0.4), x=ends[1][0], y=ends[1][1], rot=-30)
    for x, y, r in [(-0.4, -1.6, -160), (0.6, 1.7, 20)]:
        L.put(leaf(3.6, 2.0, 0.0, 6), x=x, y=y, rot=r)
    L.apply(p, Wrap(R))
    return p
