# Cull: focus read at review size, not only on the 320 x 180 thumbnail (2026-12-04)

Quality audit r5 (`portfolio/quality/audits/2026-11-30-photo-editing-r5.json`,
defect 2, open since r4) found that `shootflow cull` judged blur on a 320 x 180
grey downscale only. A sigma-6 Gaussian blur of a 1200 x 800 frame read
sharpness 0.309, above `BLURRY_BELOW` 0.2, and was written as a 2-star
alternate instead of a reject.

## What changed

`frame_analysis.analyze_media` now decodes each still once into two frames
(one ffmpeg `split`): the 320 x 180 analysis frame as before, and a grey
frame at review size, long side up to 1,600 px in the picture's own shape
(no upscaling). `focus_from_frame` cuts that frame into a 4 x 4 grid, reads
a centred patch of up to 128 px in each cell (Laplacian variance less the
grain's share, as for `sharpness`) and keeps the busiest cell, squashed as
v / (v + 60). `cull` marks a still `blurry` when the old reading is under 0.2
**or** `focus` is under `FOCUS_BLURRY_BELOW` = 0.25 (variance 20). Video keeps
the old reading only (`focus` is null). Every other score is unchanged.

## Calibration (raw output: `cull-focus-review-scale-2026-12-04.tsv`)

41 camera JPEGs, 1,772 to 7,360 px wide (Canon, Nikon, Sony, Olympus,
Panasonic, Pentax, Samsung bodies), from the public test corpus
github.com/drewnoakes/metadata-extractor-images (`jpg/`, fetched at run time,
not stored here), each also blurred with ffmpeg `gblur` at sigma 3, 6 and 12
px of the original resolution:

| copy | n | flagged blurry before | after | focus min / median / max |
|---|---|---|---|---|
| original | 41 | 0 | **0** | 0.435 / 0.903 / 0.993 |
| sigma 3 | 41 | 0 | 4 | 0.159 / 0.543 / 0.968 |
| sigma 6 | 41 | 0 | 25 | 0.059 / 0.206 / 0.850 |
| sigma 12 | 41 | 0 | 40 | 0.043 / 0.078 / 0.383 |

Before, not one of the 123 blurred copies was flagged, sigma 12 included: on
a 24 MP frame a 12 px blur is about 0.6 px at 320 px wide. The audit's own
case (testsrc2 1200 x 800, sigma 6) now reads focus 0.09 and is rejected
(`tests/test_cull_focus.py`). The lowest sharp original read 0.435, 1.7x the
line.

## Limits

- **Review size, not 100%.** Blur is judged at about a full-screen view. A
  sigma-3 blur of a 24 MP frame is 0.8 px at 1,600 px and mostly passes (37
  of 41); so do 16 of 41 sigma-6 copies, the large files among them. A
  photographer checking critical focus at 100% will still see some softness
  the cull passes.
- **Busiest cell, no AF point.** A soft subject in front of a sharp
  background reads as in focus. The browser cull page reads the camera's AF
  point (2026-11-24); the command does not yet.
- **Originals assumed sharp.** The 41 originals were not checked by a person;
  none was flagged, which is the false-reject figure on this set only.
  Low-contrast scenes (fog, night) read lower and are the likeliest false
  rejects; the reject is an XMP rating of -1, never a deletion.
- **Cost.** 0.42 s per photo before, 0.60 s after, on these files (one decode, the extra
  time is the 1,600 px scale and 16 patches in Python), measured on this
  container.

Reproduce: fetch the files, blur them as above, then
`PYTHONPATH=src python3 <script>` calling `analyze_media(..., media_type="photo")`
on each and printing `sharpness` and `focus`.
