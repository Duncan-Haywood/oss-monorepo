# Hand-written IFC file for the 2026-12-01 quality re-audit

Written by the auditor, not the tool's author
(`portfolio/quality/audits/2026-12-01-ifc-quantity-takeoff-reaudit.json`).
`audit-ft.ifc` declares FOOT, SQUARE FOOT, CUBIC FOOT and DEGREE as
conversion-based units. Expected by hand (1 ft3 = 0.028316846592 m3):

| element | by hand | m3 |
|---|---|---|
| slab 20 x 10 x 0.5 ft, 2 x 2 x 0.25 ft recess from the top | 100 ft3 gross, 99 net | 2.831685 / 2.803368 |
| raking column, 1 x 1 ft profile, 10 ft along (0, 0.6, 0.8) | 1 x 10 x 0.8 = 8 ft3 | 0.226535 |
| pipe, r 0.5 ft, wall 0.05 ft, 10 ft, steel | pi (0.25 - 0.2025) x 10 = 1.49226 ft3; 331.71 kg | 0.042256 |
| quarter ring, 0.5 x 1 ft at radius 3 ft, 90 degrees | (pi/2) x 3 x 0.5 = 2.35619 ft3 | 0.066720 |
| CSG cylinder r 1 ft, h 4 ft | 4 pi = 12.566 ft3 | 0.355839 |
| angle 0.5 x 0.5 x 0.05 ft, 20 ft, steel | 0.0475 x 20 = 0.95 ft3; 211.17 kg | 0.026901 |

The raking column's length along the member is 10 ft (3.048 m), and its
cross-section square to the member 1 x 0.8 = 0.8 ft2 (0.074322 m2). The
tool read 8 ft (2.4384 m), its rise, and 1 ft2 until the 2026-12-02 quality
fix; it now reads 3.048 m and 0.074322 m2.

    node ventures/ifc-quantity-takeoff/cli.mjs ventures/ifc-quantity-takeoff/eval/audit-2026-12-01/audit-ft.ifc --rows /dev/stdout
