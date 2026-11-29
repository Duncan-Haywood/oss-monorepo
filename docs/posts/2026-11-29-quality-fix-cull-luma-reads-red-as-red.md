---
title: "Quality fix: the photo cull judged exposure with TV-era brightness weights"
seo_title: "BT.601 vs Rec. 709 luma in an automatic photo culling tool"
date: 2026-11-29
tags: [quality-audit, photo-editing, photography, testing]
description: "ShootFlow's cull scored exposure on ffmpeg's default greyscale, which weighs red and green by BT.601. Switched to Rec. 709 / sRGB luma for every source, with a test that reads red, green and blue swatches."
---

ShootFlow's [photo cull](../../ventures/photo-editing/) rates each frame's
sharpness, exposure and contrast from a small greyscale copy of the picture,
and a frame that reads as badly exposed loses its keeper rating. The
[quality audit of 2026-11-19](../../portfolio/quality/audits/2026-11-19-photo-editing-r4.json)
listed, as an open medium defect since its third round, that the greyscale copy
used the wrong brightness weights and that nothing said so.

## What was wrong

The cull asked ffmpeg for `format=gray`. On an RGB file (a PNG, a TIFF, a
developed raw) ffmpeg's converter applies the BT.601 weights from standard
definition TV: 0.299 red, 0.587 green, 0.114 blue. Photographs in sRGB, and HD
video, use the Rec. 709 weights (ITU-R BT.709-6): 0.2126, 0.7152, 0.0722.
Measured on full-intensity swatches through the cull's own decode path:

| swatch | BT.601 (before) | Rec. 709 (after, and expected) |
|---|---|---|
| red `FF0000` | 76 | 54 |
| green `00FF00` | 149 | 182 |
| blue `0000FF` | 29 | 18 |

On a sunset-orange frame (pixels 199, 58, 20) mean luma went from 96.0 to 84.0
(hand calculation with the Rec. 709 weights: 85.2) and the exposure score from
0.800 to 0.700; on a forest green (44, 105, 46) luma rose from 80.0 to 87.0
(hand: 87.8) and exposure from 0.667 to 0.725. On ffmpeg's `testsrc2` chart,
whose colours roughly balance, the score moved by 0.005. So the error is small
on a neutral scene and about a tenth of the exposure score on a scene
dominated by one saturated colour: red and orange scenes were read as brighter
than they are, foliage as darker.

## The fix

`frame_analysis.py` now converts every source to planar RGB first (YUV
sources such as JPEG and video are decoded with their own matrix), mixes each
channel to `0.2126 R' + 0.7152 G' + 0.0722 B'` with ffmpeg's
`colorchannelmixer`, and only then takes greyscale, where the three channels
are already equal. The weights are a named constant, `LUMA_WEIGHTS`, and the
module docstring and README say which standard they come from.

`tests/test_frame_analysis.py` (`LumaWeightTests`) generates red, green and
blue PNG swatches and checks the cull reads 54, 182 and 18 within 1.5 levels,
and that a red JPEG reads as Rec. 709 luma rather than its stored BT.601 Y
plane. With the old filter put back, four of those checks fail
(`quality_mutate.py`, red JPEG reads 76.0 against 54).

## What is still not at the bar

- **The exposure target is fixed.** Exposure is closeness of mean luma to
  level 120 (about sRGB 18% grey). A deliberately low-key portrait or a bright
  snow scene still scores as under or over exposed. That is now documented in
  the code and README, not fixed; a histogram-shape or zone-based reading would
  be the next step.
- **Focus is judged on a 320 x 180 copy** (the same audit's defect 2), so a
  frame blurred slightly at full size can survive as an alternate. Not touched
  here.

The same PR corrects `AGENTS.md`, which still called ShootFlow
"stdlib-only, zero third-party dependencies" while its raw developer imports
numpy and compiles C kernels through `ctypes` (defect 6).

ShootFlow's outputs are suggestions for a photographer to review, not a
replacement for looking at the frames.
