# Für Leya jewelry (first collection: Petal & Wing)

Original jewellery designs: flowers, butterflies, hearts, bows, tiaras and
pastel fancy-cut stones. Each one is **code** that builds casting-ready STL
files for one-off lost-wax casting, plus a light 3D model for the store.

- **46 matching sets** (`src/sets/s00` to `s45`), 15 pieces each: a statement
  ring, cocktail, eternity, stacker, bypass and toi-et-moi rings, studs, drops,
  a pendant, a station necklace, a chain bracelet, a cuff, a bangle, an anklet
  and a tiara. 690 pieces in all. Sets s20 to s45 and the finished versions of
  s01 to s18 were recovered on 2026-12-02 from branches that never reached
  `main` (`docs/reports/2026-12-02-for-leya-jewelry-recovery.md`).
- **138 standalone designs** (`src/designs.py`, `src/overrides/`, `src/new/`),
  mostly rings plus some cuffs and bangles, ranked in
  **[CATALOGUE.md](CATALOGUE.md)**. Eight of them are in the store.
- The STLs are not committed (several GB); build them with the commands below.
  The GitHub Release named in earlier versions of this file was never
  published.
- Licence: **all rights reserved** ([LICENSE](../LICENSE)). The designs are published
  for reading, not for reuse.

## Each design ships as
- `*_with-gems.stl`: metal with prong heads, bezels and stone seats cut, each seat with a light hole
- `*_no-gems.stl`: the same piece with each stone replaced by a domed silver cabochon (the cheapest to make)
- `*_stones-reference.stl`, `stones.txt` (a shopping list in calibrated stock sizes) and `spec.json`
- for the store: a CAD render (`store/img/jewelry/pieces/<slug>.webp`) and a 3D model
  (a slice of `store/web3d/<set>-pack.glb`, indexed in `web3d-index.json`)

The units are mm. Rings are US 6 / UK L½ (16.51 mm inside) and resized to order
(`src/make_size.py`). Bangles are 64 mm inside. Cuffs are about 58 × 48 mm inside
with a 26–30 mm opening.

## Casting rules built in
- Plates are at least 0.95 mm thick, wires at least 0.8 mm across, openwork bars at least 0.8 mm wide.
- Prongs are at least 1.0 mm across, with a shallow seat notch. Bezel walls are straight and at least 0.6 mm through the girdle zone.
- Every design is one connected solid in both variants.
- A ray test estimates thin metal and flags any design with more than 4% of its surface under 0.5 mm. Five standalone designs are slightly over and marked ⚠ in the catalogue.

## Building
```
cd src
pip install manifold3d trimesh shapely numpy scipy rtree pillow fast-simplification
npm install three@0.170.0                 # for the renders (also needs Playwright with Chromium)
JW_WORKERS=4 python3 build.py [slug ...]  # designs -> out/<slug>/ (a set of 15 takes about 30 s on 4 cores)
python3 jtool.py check <slug>             # build + checks + render one design
python3 render_all.py [slug-prefix ...]   # render/png/<slug>_g_34.png and friends
python3 make_store_catalog.py             # ../catalog.json for the storefront (making-cost estimates, not prices)
python3 make_web_assets.py                # store images and store/data/jewelry-sets.json
python3 export_web3d.py --tris 16000 --max-kb 256 <slug ...>   # web3d/<slug>.glb + anchors (see AR_TRYON.md)
python3 pack_web3d.py                     # one store/web3d/<set>-pack.glb per set + ../web3d-index.json
python3 make_size.py <slug> 7.5           # one ring at another US size
```
Then `node ../../store/build.mjs` rebuilds the store catalogue. The site's host
allows a limited number of files (`platform/pages/cloudflare/README.md`), which
is why the 3D models ship as one pack per set rather than one file each.

`src/jlib.py` is the geometry library: band sweeps, petals and leaves offset
along their surface normal, butterflies, filigree, round and fancy-cut stones,
prong heads, bezels, seat cutters, and the wrap that bends a flat layout onto
the finger. `src/pieces.py` builds the 15 piece types every set uses, and
`SET_AGENT_BRIEF.md` is the brief the set agents worked from. `src/designs.py`
holds the first 98 standalone designs, `src/overrides/` the refined versions
written by the refiner agents, and `src/new/` the 40 designs added by the
creator agents (`DESIGN_AGENT_BRIEF.md`).
