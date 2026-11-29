#!/usr/bin/env python3
"""Writes the HTML for test/fixtures/pdf/zoned-drawing-outlined-border.pdf: an invented one-sheet
drawing whose callouts and title block are real text, but whose border zone letters and numbers are
glyph outlines (filled paths), as a CAD export that outlines its border font prints them. The PDF's
text layer then carries the callouts and no zone labels. Needs fontTools (pip install fonttools)
and DejaVu Sans; print the HTML with stroked-border-drawing.mjs.

Usage: python3 stroked-border-drawing.py > drawing.html
"""
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
W, H = 792, 612  # US letter landscape, points
OUT, IN = 18, 36  # outer and inner frame inset
SIZE = 11  # label glyph size, points

font = TTFont(FONT)
cmap = font.getBestCmap()
glyphs = font.getGlyphSet()
upm = font["head"].unitsPerEm


def outline(text, cx, cy):
    """SVG path data for `text` centred on (cx, cy), page y down."""
    s = SIZE / upm
    adv = sum(glyphs[cmap[ord(c)]].width for c in text) * s
    cap = 0.73 * SIZE  # DejaVu cap height is about 0.73 em
    x = cx - adv / 2
    base = cy + cap / 2
    d = []
    for c in text:
        g = glyphs[cmap[ord(c)]]
        pen = SVGPathPen(glyphs)
        g.draw(TransformPen(pen, (s, 0, 0, -s, x, base)))
        d.append(pen.getCommands())
        x += g.width * s
    return " ".join(d)


paths = []
cols = 8
rows = "ABCD"
zw = (W - 2 * IN) / cols
zh = (H - 2 * IN) / len(rows)
mid = (OUT + IN) / 2
for i in range(cols):
    n = str(cols - i)  # ASME: numbers from the right
    cx = IN + (i + 0.5) * zw
    paths.append(outline(n, cx, mid))
    paths.append(outline(n, cx, H - mid))
for j, letter in enumerate(rows):
    cy = H - IN - (j + 0.5) * zh  # ASME: letters from the bottom up
    paths.append(outline(letter, mid, cy))
    paths.append(outline(letter, W - mid, cy))

ticks = []
for i in range(1, cols):
    x = IN + i * zw
    ticks += [f"M{x:.2f} {OUT}V{IN}", f"M{x:.2f} {H - IN}V{H - OUT}"]
for j in range(1, len(rows)):
    y = IN + j * zh
    ticks += [f"M{OUT} {y:.2f}H{IN}", f"M{W - IN} {y:.2f}H{W - OUT}"]


def zone_xy(letter, number, fx=0.5, fy=0.5):
    """A point inside zone letter+number, page y down."""
    i = cols - int(number)
    j = rows.index(letter)
    return IN + (i + fx) * zw, H - IN - (j + 1 - fy) * zh


callouts = [
    ("4.000 ±.005", "D", "7"),
    ("1/4-20 UNC-2B", "C", "4"),
    ("Ø.201 +.003/-.000", "B", "3"),
    ("R.125 ±.010", "C", "6"),
]
texts = []
for t, letter, number in callouts:
    x, y = zone_xy(letter, number)
    texts.append(f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="middle">{t}</text>')

tb = [
    "PART NO. BRK-3001 REV A",
    "MATERIAL: 6061-T6 ALUMINUM",
    "UNLESS OTHERWISE SPECIFIED: .XXX ±.005",
]
for k, t in enumerate(tb):
    texts.append(f'<text x="{W - IN - 236}" y="{H - IN - 50 + k * 14}" font-size="8">{t}</text>')

print(f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
@page {{ size: 11in 8.5in; margin: 0 }}
html, body {{ margin: 0; padding: 0 }}
svg {{ display: block; width: 11in; height: 8.5in }}
text {{ font-family: "DejaVu Sans"; font-size: 10px }}
</style></head><body>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">
<rect x="{OUT}" y="{OUT}" width="{W - 2 * OUT}" height="{H - 2 * OUT}" fill="none" stroke="#000" stroke-width="1"/>
<rect x="{IN}" y="{IN}" width="{W - 2 * IN}" height="{H - 2 * IN}" fill="none" stroke="#000" stroke-width="1.4"/>
<path d="{' '.join(ticks)}" stroke="#000" stroke-width="0.8" fill="none"/>
<path d="{' '.join(paths)}" fill="#000"/>
<rect x="{W - IN - 240}" y="{H - IN - 62}" width="240" height="62" fill="none" stroke="#000" stroke-width="0.8"/>
<path d="M150 180H330V330H150Z M440 220H530V300H440Z" stroke="#000" stroke-width="1" fill="none"/>
{chr(10).join(texts)}
</svg></body></html>""")
