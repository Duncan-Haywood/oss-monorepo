# Brief: themed matching sets (for set agents)

Working dir: `ventures/petal-and-wing/jewelry/src` in the repo checkout
(`/home/user/oss-monorepo/ventures/petal-and-wing/jewelry/src`). Always `cd` there and use `python3`.
Prefix every jtool call with `PLAYWRIGHT_DIR=/opt/node22/lib/node_modules/`.

## Setup in a fresh cloud session (skip if `python3 -c "import manifold3d"` already works)
```
cd ventures/petal-and-wing/jewelry/src
pip install manifold3d trimesh shapely numpy scipy rtree pillow
npm init -y >/dev/null; npm install three@0.170.0          # renderer; Chromium + Playwright are preinstalled
export PLAYWRIGHT_DIR=$(npm root -g)/                     # use this in place of /opt/node22/lib/node_modules/ if it differs
python3 jtool.py check s00-ring-statement                  # smoke test: must print a PASS verdict
```
In a cloud session of your own: commit ONLY your `sets/<id>_<theme>.py` and push it to your branch when done
(and once midway); do not open a pull request; the coordinating session merges your file.

## What the client wants
The brand is **Für Leya** (working name; the first collection was "Petal & Wing"). It sells girly,
princessy jewellery that is cast one-off in sterling silver, gold vermeil or solid gold and set with CZ stones.
Each product is a themed **matching set**, all pieces designed together so they read as one family when
worn together. Your set has these pieces:

| pieces | type | notes |
|---|---|---|
| 6 | rings | a range: statement, cluster or cocktail, eternity or half-eternity band, dainty stacker, bypass or open ring, and one more (toi et moi, chevron, garland...) |
| 3 | bracelets | cuff (sized to a 6.5 in wrist), closed bangle (64 mm, must pass over the hand), chain bracelet with a cast station |
| 2 | necklaces | pendant on an 18 in chain, plus a station/bar necklace on 16 in |
| 2 pairs | earrings | studs, and drops on ear wires (a pair = cast twice: `qty=2`) |
| 1 | anklet | a cast station on a 9 in anklet chain (7.5 in ankle) |
| 1 | tiara | the front of a tiara on the head curve, wired to a stock tiara band |

**Theme first.** Pick a coherent motif language and palette. Use a scale ladder (XL/L/M/S) of the same
motif so the big and small pieces clearly match. Study the reference set
`sets/s00_sweetheart_garden.py` and copy its structure. **Originality (legal):** original designs only.
Do not recreate any existing product and do not use brand names.

**Read `../INSPIRATION.md`** (the owner's own taste from their board) and lean into it where it fits your theme.
New stone shapes: `baguette`, `tapered_baguette` (narrow end +X), `radiant`. Calibrated sizes: baguette 4x2, 5x2.5, 6x3; tapered baguette 5x2.5x1.5 (use d=(5,2.5)); radiant 6x4, 7x5, 8x6.

## Framework (read `pieces.py`; everything from `designs.py` is also available)
- Every builder takes `layout(L)`, a function that places parts and seats in a flat local frame
  (x across, y along, z up, base at z=0). It is the same Layout API as the rings in `designs.py`.
- `ring(slug, layout, size, shank, **kw)` (default US 6; the store also builds 5.5 and 6.5),
  `cuff(slug, layout, ...)`, `bangle(slug, layout, ...)`,
  `station(slug, kind, layout)` (loops at both ends; for the chain bracelet, anklet and station necklace),
  `pendant(slug, layout)` (adds a bail), `earring(slug, layout, 'stud'|'drop')`,
  `tiara(slug, layout)` (layout y = height above the bottom rail, rail at y 0..2.4; span 130 mm).
- Register each piece with `@set_piece(slug, title, ptype, SET, blurb, bom=BOM[...], qty=...)` on a function
  `def build_<slug_with_underscores>(size=6.0): return ...`. **The function name must be unique** (CI rejects duplicates).
  BOM keys: `stud`, `drop`, `necklace16`, `necklace18`, `anklet`, `chain_bracelet`, `tiara`.
- Motifs: `blossom`, `floret` (**use it for any blossom with petals under about 3.5 mm**, because tilted small petals
  cast thin), `leaf`, `butterfly3d`, `stone_flower`, `stone_butterfly`, `packed_cluster`, `petal3d`,
  `flower3d`, `heart`, `openwork`, `capsule_chain` (wires), `plate`, fancy stones via seat dicts
  `dict(kind='prong', shape='pear', d=(6,4), pos=(x,y,z), rot=deg, color=...)`.
- Stone settings are automatic and proportional. Stones under 2.3 mm are bead (pavé) set, larger rounds get
  prongs about 0.16·d + 0.3 mm, and bezels have a thin wall with the lip at the crown. Don't hand-roll heads.

## Rules (the client pays for every failed cast)
- Stocked stone sizes only: rounds 1.5, 1.8, 2, 2.5, 3, 3.5, 4, 5, 6 mm; pear 5x3, 6x4, 7x5, 8x5;
  marquise 4x2, 5x2.5, 6x3, 8x4; oval 5x3, 6x4, 7x5, 8x6; octagon 6x4, 7x5, 8x6; heart 4, 5, 6, 8.
  Colours: white pink blush lavender aqua peach mint ruby sapphire champagne yellow.
- Plates 0.95 mm or more; wires at least 0.8 mm across; openwork bars at least 0.8 mm. Each piece must be one connected solid in
  both variants, with no auto-bridge over 1.5 mm. Rings stand at most about 7 mm off the finger.
- Weights: rings 1.5-6 g, studs 0.2-1 g each, drops 0.4-2 g, pendants 1-5 g, stations 0.3-3 g,
  cuffs and bangles 8-22 g, tiaras 8-30 g.
- `python3 jtool.py check <slug>` builds both variants, prints JSON with a `verdict` and writes a sheet PNG.
  **Read the sheet PNG and look at it.** Iterate until it looks beautiful and passes, at about 4 checks per piece at most.
  Builds share a lock with other agents, so a check can wait.

## Where you may write
Only `sets/<your set id>_<theme>.py` (e.g. `sets/s07_rose_garden.py`), with slugs prefixed by your set id.
Do not edit any other file. If you find a library bug, work around it in your own file and report it.

## Final report (plain text, terse)
Line 1: `<set id> | <theme name> | <one-sentence theme description> | palette`
Then one line per piece:
`slug | type | beauty 1-10 | castability 1-10 | grams with/no gems | stones | one-line description`
Then up to 3 lines of notes. Score honestly: the client picks from these.
