---
title: "Does the photo scorer still work on real photographs?"
date: 2026-11-08
tags: [photo-editing, shootflow, measurement]
description: "ShootFlow's frame scores were tuned on synthetic patches. We degraded two real photos by known amounts: blur, grain and exposure track, tilt does not."
---

ShootFlow scores a frame for sharpness, grain, exposure and tilt, but its thresholds were set on synthetic patches. A new script, `tools/real_photo_calibration.py`, takes real photographs, adds a known blur, noise, rotation or brightness change, and prints what the analyser reads back.

On two OpenCV sample photos (a building and a butterfly): sharpness falls steadily as blur grows (butterfly 0.98 to 0.04 over 0 to 8 px) and does not mistake grain for detail. The grain estimate rises with injected noise but under-reads, 8.7 for a true 32 on the building, probably because of JPEG compression. Exposure peaks at the original and falls both ways.

Tilt failed. Rotating the photos 0 to 8 degrees did not move the estimate in any usable way, and its confidence stayed at 0.04 to 0.10. The estimator needs long straight edges; a butterfly has none and a building has perspective lines at many angles. Because the story penalty is scaled by confidence, nothing is wrongly penalised, but crooked frames go uncaught.

Limits: two photos, no human picks, no photo with a real horizon. The next step is to repeat this on a sea or table-edge shot and try a stronger line detector.

## 2026-12-04: the thumbnail hid the blur

A quality audit found the culler's blur check looked only at a 320 x 180 thumbnail, so a sigma-6 blur of a 1200 x 800 photo read 0.31 and was kept as an alternate. We re-ran the calibration at scale: 41 real camera JPEGs (1,772 to 7,360 px wide, from a public metadata test corpus) plus copies blurred by 3, 6 and 12 px. The old check flagged **none** of the 123 blurred copies, not even the 12 px ones, which shrink to about half a pixel at thumbnail size.

`shootflow cull` now also reads each still at review size (long side up to 1,600 px) in the busiest of 16 cells and rejects it under 0.25. On the same set it flags 4 of 41 copies at 3 px, 25 of 41 at 6 px and 40 of 41 at 12 px, and none of the 41 originals (the lowest original read 0.435). Raw numbers: `ventures/photo-editing/eval/cull-focus-review-scale-2026-12-04.md`.

Limits: blur is judged at about a full-screen view, so softness that shows only at 100% on a 24 MP file can still pass; a soft subject in front of a sharp background reads as in focus, because the command does not read the camera's AF point yet; the originals were not checked by a person, so "no false rejects" holds for this set only.
