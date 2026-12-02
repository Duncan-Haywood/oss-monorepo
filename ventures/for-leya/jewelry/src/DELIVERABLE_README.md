# Petal & Wing: Sterling Silver Jewelry CAD

Original designs, generated parametrically, mostly rings and some bracelets. They're ranked:
`recommended/` holds the top 70, `also-built/` holds the rest. `catalogue.csv` lists every design with
its scores, weights and stone counts.

**Units are millimetres.** The metal is sterling silver 925. Rings are **US size 6** (inner diameter 16.51 mm).
Closed bangles are 64 mm inside. Cuffs are about 58 × 48 mm inside with a 26–30 mm opening.

## What is in each design folder

| File | What it is | Send to the caster? |
|---|---|---|
| `*_with-gems.stl` | Metal with prong heads, bezels and seats already cut (each seat has a light/cleaning hole) | **Yes**, if you want stones |
| `*_no-gems.stl` | Same design with each stone replaced by a domed metal cabochon or bead | **Yes**, for an all-silver piece (cheapest) |
| `*_stones-reference.stl` | The stones only, positioned. For previews and for the setter's reference | Optional, for reference only |
| `stones.txt` | Shopping list: shape, calibrated size, colour, count and setting for every stone | Give to the setter or stone supplier |
| `spec.json` | Weights, bounding box, minimum-thickness estimate, stone list | — |
| `preview_*.png` | Renders: with gems in 3/4 view, top view, and no gems | — |

The STLs are **watertight single solids with no sprues**. Casting houses add their own sprues and
compensate for shrinkage, so **don't scale the files**.

## Casting rules these designs follow
- Plates (petals, wings, leaves) are at least 0.95 mm thick, wires at least 0.8 mm across, openwork bars at least 0.8 mm wide.
- Ring shanks are 1.4–2.0 mm thick.
- Prongs are at least 1.0 mm across, and bezel walls at least 0.6 mm.
- These meet the published minimums of the self-serve casters (Shapeways and i.materialise both list 0.6–0.8 mm walls and 0.8–1.0 mm wires for silver).
- Each design is one connected solid in both versions, checked automatically.
- An automatic ray test estimates thin metal. It flags anything where more than 4% of the surface is under 0.5 mm.
- The remaining thin spots are mostly prong tips, petal tips and pavé seat walls. Those are normal, but it's worth asking the caster to look at them on any design rated castability 6.
- Stones are **calibrated stock sizes**: rounds 1.5–6 mm, pear 5×3 / 6×4 / 7×5 / 8×5, marquise 4×2 / 5×2.5 / 6×3 / 8×4, oval 5×3 to 8×6, octagon 6×4 to 8×6, heart 4 / 5 / 6 / 8 mm. Cubic zirconia, lab sapphire, lab spinel and moissanite all come in these sizes.

## Getting a one-off made (researched Dec 2026; confirm prices with the vendor)
**Cheapest route:** order the **no-gems** version from a self-serve casting service, or order the
**with-gems** version and have a local jeweller set the stones.

- **Casting only (open to the public, upload the STL):**
  - **Shapeways** (silver casting is back on self-serve since Feb 2025; you get the price in the uploader)
  - **i.materialise** (instant price for silver up to 3 cm³; 8–15 business days)
  - **Sculpteo**
  - **Lost Wax Cast** ("Cast My Ring")
  - **Castimize**
  - **Cooksongold** in the UK: no minimum order, you pay metal by weight, about £6 for a hallmark.
  - None of these set stones.
- **Casting plus stone setting:** independent casting shops are the realistic option.
  - **Kaprielian** (NYC) has an instant print-and-cast estimate and also does setting.
  - Silva Jewelers and Lukas Casting (NYC) quote per job.
  - **Hoover & Strong** lists about $31.50 per printed piece, about $3.89 per melee stone setting and about $9.49 per centre stone. Phone to confirm they take public orders.
  - Stuller and Specialty Casting are **trade-only**.
- **Rough costs:** about $35–120 per cast silver ring at consumer services, plus about $3–10 per stone set. The pavé and cluster designs (15–30+ stones) cost the most to set; the stone count is in `catalogue.csv`.
- **Overseas (Panyu / Guangzhou):** factories usually want 20–30 pieces per design, so ask for a "sample" order to get a one-off. Ask for an XRF 925 assay and nickel test results, and pay through a buyer-protected method.
  - US import: the de minimis exemption is suspended, so expect duty.
  - UK: silver over 7.78 g needs a UK hallmark to be sold as silver.

## Other ring sizes
Every design is code, so you can regenerate any one at any US size:
```
cd source
pip install manifold3d trimesh shapely numpy scipy
python3 make_size.py <slug> 7.5
```

## Notes
- The colours are suggestions; any stone of the same shape and size fits the seat.
- These are original designs. They were inspired by the style of pastel, stone-forward fashion jewellery, not copied from any specific product.
- The renders are previews, not photographs. Have the caster review each file before paying for metal.
