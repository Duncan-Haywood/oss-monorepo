# Für Leya jewelry (first collection: Petal & Wing)

Original sterling silver jewellery designs: flowers, butterflies, hearts, bows,
tiaras and pastel fancy-cut stones. There are 138 designs, mostly rings plus some
cuffs and bangles. Each one is **code** that builds casting-ready STL files for
one-off lost-wax casting.

- **[CATALOGUE.md](CATALOGUE.md)**: every design, ranked, with its scores,
  weight, stone count and description.
- **Download the STLs and previews** from the repository's GitHub Release
  `petal-and-wing-v1`. It has two zips: `top70` (the 70 highest-scored) and
  `more` (the rest). The STLs are not committed (2.9 GB). The release README
  covers ordering one-offs, choosing casting services and sourcing stones.
- Licence: **all rights reserved** ([LICENSE](../LICENSE)). The designs are published
  for reading, not for reuse.

## Each design ships as
- `*_with-gems.stl`: metal with prong heads, bezels and stone seats cut, each seat with a light hole
- `*_no-gems.stl`: the same piece with each stone replaced by a domed silver cabochon (the cheapest to make)
- `*_stones-reference.stl`, `stones.txt` (a shopping list in calibrated stock sizes) and `spec.json`

The units are mm. Rings are US 6 (16.51 mm inside). Bangles are 64 mm inside. Cuffs are about 58 × 48 mm inside with a 26–30 mm opening.

## Casting rules built in
- Plates are at least 0.95 mm thick, wires at least 0.8 mm across, openwork bars at least 0.8 mm wide.
- Prongs are at least 1.0 mm across, with a shallow seat notch. Bezel walls are straight and at least 0.6 mm through the girdle zone.
- Every design is one connected solid in both variants.
- A ray test estimates thin metal and flags any design with more than 4% of its surface under 0.5 mm. Five designs are slightly over and marked ⚠ in the catalogue.

## Building
```
cd src
pip install manifold3d trimesh shapely numpy scipy rtree pillow
python3 build.py                          # every design -> out/<slug>/ (about 15 min on 2 cores)
python3 make_size.py <slug> 7.5           # one ring at another US size
python3 jtool.py check <slug>             # build + checks + render one design (needs node, three, playwright)
python3 render_all.py && python3 package.py   # previews, ranked folders and the two zips
python3 make_store_catalog.py             # ../catalog.json for the storefront (making-cost estimates, not prices)
```
`src/jlib.py` is the geometry library: band sweeps, petals and leaves offset
along their surface normal, butterflies, filigree, round and fancy-cut stones,
prong heads, bezels, seat cutters, and the wrap that bends a flat layout onto
the finger. `src/designs.py` holds the first 98 designs. `src/overrides/` holds
the refined versions written by the refiner agents, and `src/new/` the
40 designs added by the creator agents. `DESIGN_AGENT_BRIEF.md` is the brief
those agents worked from.
