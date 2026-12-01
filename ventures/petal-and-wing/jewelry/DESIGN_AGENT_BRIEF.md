# Brief: girly sterling-silver jewelry CAD (for design agents)

Working dir: `ventures/petal-and-wing/src`
(always `cd` there; use `python3`).

## The client and the goal
A client wants ~70 original designs (mostly rings, some bracelets) to hand-pick from, which they will send as
STL to casting houses for **one-off** pieces in **sterling silver 925**, set with cheap CZ / lab stones. Style:
**very princessy, girly, floral, butterflies, hearts, bows**; intricate and detailed but still a **simple,
reliable casting**. Their references (not to copy) are pastel, stone-forward fashion jewelry: flowers and
butterflies whose petals/wings are **fancy-cut stones** (pear, marquise, oval, heart, octagon) in prong
settings, multicolour pastel stones, scattered clusters of round stones in different sizes, halos, hearts.
Every design ships in two variants, built automatically from the same code: **with gems** (prong heads /
bezels / cups with seats cut) and **no gems** (stone seats replaced by domed metal cabochons/beads).

**Originality rule (legal):** make original designs. Do not recreate a specific existing product, and do not
use brand or product names in slugs/titles/descriptions.

## Casting & wearability rules (they matter: the client pays for every failed cast)
- metal plates (petals, wings, leaves) >= 0.95 mm thick; wires >= 0.8 mm dia (radius >= 0.4); openwork bars >= 0.8 mm wide
- prongs >= 0.9 mm dia (library default); bezel walls >= 0.55 mm; stones >= 1.5 mm round
- **ONE connected solid** in both variants. The build auto-adds a 1 mm "bridge" wire to join stray parts and
  reports its length; a bridge > 1.5 mm means parts don't touch: fix the layout instead.
- rings stand <= ~9 mm off the finger (prefer <= 7), nothing sharp or snaggy, ornaments overlap the band.
- stones need ~0.3–1.0 mm clearance between girdles so prongs of neighbours don't collide.
- calibrated stone sizes only (what suppliers stock): rounds 1.5, 1.8, 2, 2.5, 3, 3.5, 4, 5, 6 mm;
  pear 5x3, 6x4, 7x5, 8x5; marquise 4x2, 5x2.5, 6x3, 8x4; oval 5x3, 6x4, 7x5, 8x6; octagon 6x4, 7x5, 8x6;
  heart 4, 5, 6, 8 mm. Colours (render names): white pink blush lavender aqua peach mint ruby sapphire champagne yellow.
- Weight guide: rings 2–6 g, bracelets 8–25 g.

## Tools
- `python3 jtool.py check <slug>`: builds both variants, prints a JSON spec (grams, parts, bridges_mm,
  thin wall estimate, top_height_mm, stone list) with a `verdict` (PASS or a list of problems), renders, and
  prints `sheet_png`. **Read that PNG with the Read tool and look at it**: [with gems 3/4 view | top view | no-gems 3/4].
  Builds are rate-limited by a shared lock (other agents are building too); a check takes ~10–60 s.
- `python3 jtool.py list`: all slugs and the file each comes from.
- Read `jlib.py` (geometry library) and `designs.py` (the current 98 designs) for working examples.
- Keep to about **5 check runs per design**; stop iterating when it is good.

## Library cheat-sheet (from designs.py: `from designs import *` gives you everything)
- Frame: designs are laid out flat in a local XY plane (x = around the finger, y = along the finger, z = up),
  then wrapped onto the band. `Layout()` collects parts; `L.put(manifold, seats, x, y, z, rot)`;
  `L.seat(kind, d, x, y, z, color)`; fancy seats are dicts: `dict(kind='prong', shape='pear', d=(6,4), pos=(x,y,z), rot=deg, color='pink')`
  (pear/heart point toward +x before rot). `L.apply(piece, Wrap(piece.Rtop - 0.35))` for rings;
  `chain(lift(dihedral_deg, y_tilt), Wrap(...))` to lift wings / tilt; `L.apply(p, cuff_wrap(p))` for cuffs.
- Rings: `p = new_ring(slug, size, shank, **kw)`, shanks: 'taper' 'slim' 'split' 'rope' 'vine' 'beaded' 'scallop' 'ribbon'.
  `p.Ri` inner radius, `p.Rtop` outer radius at the top. Size default US 6.
- Bracelets: `new_cuff(slug, ax=29, az=24, gap=26, w, t, rails=False, closed=False, taper)`; closed bangles: see
  `daisy-chain-bangle` (Piece + shank_tapered(Ri=32) + Wrap).
- Motifs: `blossom(...)`, `flower3d(layers, center)`, `petal3d`, `leaf(...)`, `butterfly3d(span, style, pattern, ...)`
  (styles classic/swallowtail/round/scalloped/heart; patterns veins/filigree/lace/engraved/spots/stained/solid),
  `stone_flower(L, shape, n, l, w, r, colors, center_d)`, `stone_butterfly(L, ...)`, `packed_cluster(L, region, sizes, colors)`,
  `mixed_cocktail`, `heart(size)` (shapely), `petal_outline`, `openwork`, `hex_holes`, `plate(shapely_geom, t)`,
  `capsule_chain(points, r)` (wires), `stamens`, `fancy_outline(name, L, W)`, `fz(min_dim)` (girdle height over a plate).
- Seats sit with the girdle at the given z; a prong head needs ~0.43*d+0.6 mm of depth below the girdle, which the
  library fills with a base post; give it something to stand on (a plate/disc or the band).
- Register designs with the decorator: `@design('slug', 'Title', 'ring'|'bracelet', 'one-line description')` on a
  function `def _d(size=6.0): ... return piece`.

## Where you may write (IMPORTANT: 40 agents share this folder)
- **Do not edit** jlib.py, designs.py, catalog.py, build.py, jtool.py, render_*, or other agents' files.
- Refiners: write `overrides/<slug>.py` (same slug as the design it replaces; it wins over designs.py).
- Creators: write `new/<your-agent-tag>.py` with slugs prefixed by your tag (e.g. `b07-...`).
- If you find a bug in jlib, work around it in your own file (copy and modify the function) and mention it in your report.
- Start your module with `from designs import *` (plus `import math, numpy as np` and shapely if needed).

## Final report (your final message; plain text, terse)
For each design you own or made, one line:
`slug | KEEP / IMPROVED / NEW / DROP | beauty 1-10 | castability 1-10 | grams with/no gems | stones | one-line description`
then up to 3 lines of notes (problems you could not fix, library bugs found).
Be honest in the scores: the client will hand-pick from them, so inflated scores waste their time.
