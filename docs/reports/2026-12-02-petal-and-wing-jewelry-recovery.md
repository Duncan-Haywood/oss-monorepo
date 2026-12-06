---
kind: note
date: 2026-12-02
---
# Petal & Wing jewelry: where the designs went, and how they came back (2026-12-02)

The owner asked where the jewelry design work had gone ("there was probably
100 agents working on designs") and for real renders, 3D rotate previews,
camera try-on and normal UK jewelry e-commerce features, with the jewelry as
the store's home page.

## Where it was

On 2026-12-01 about 45 agent sessions each designed one 15-piece set on its own
branch, `claude/petal-and-wing-s01` to `claude/petal-and-wing-s45`, plus one on the 3D
export (`claude/petal-and-wing-web3d`). PR #20910 merged sets s00 to s19 from an
early point. After that:

| Branches | State on 2026-12-02 | What `main` had |
|---|---|---|
| s01 to s18 | 17 or 18 commits ahead of where #20910 forked: the finished, checked versions ("all 15 pieces pass jtool check") | early versions, several sets with only 7 to 10 of 15 renders |
| s20 to s45 (26 sets, 390 pieces) | never in a PR | nothing |
| petal-and-wing-web3d | later exporter (crease normals, 24k / 400 KB budget) and the AR guide with test results | the earlier exporter |

`platform/ci/adopt_stranded.py` had started opening one draft PR per branch
(PR #21050 for s43, PR #21141 for s44, PR #21245 for s41), a few a day.

Separately, PR #20925 changed `jewelry/catalog.json` to schema 2 and the store
build still read schema 1, so even the merged pieces lost their prices and
images on the site. PR #21231 (the `/petal-and-wing/` path move) fixed that.

## What this run did

1. Took `main`'s shared library (`jlib.py`, `pieces.py`: a superset of every
   branch's copy) and each branch's own set file, and rebuilt all 46 sets and
   the 8 standalone store designs from source: STLs, checks, renders, store
   catalogue. 690 set pieces + 8.
2. Exported a 3D model per piece (`export_web3d.py --tris 16000 --max-kb 256`)
   and packed them one file per set (`pack_web3d.py`).
3. Store: jewelry is the home page (`index.html`; the clothing home moved to
   `clothing.html`; `jewelry.html` redirects), a product page per piece
   (`jewel.html?id=`) with the 3D viewer, metal switch, UK ring sizes,
   engraving, gift note, wishlist, "complete the set", hallmark and UK
   cancellation facts, and camera try-on (MediaPipe, on device).
4. UK: prices in pounds at a planning rate (`config.json` `gbpPerUsd`), UK
   letter ring sizes, Hallmarking Act thresholds, the 14-day cancellation
   right with the personalised-goods exception (terms section 3a, a draft).

## Rebuild

`ventures/petal-and-wing/jewelry/README.md`, "Building". A full rebuild of 46 sets
took about 70 minutes on 4 cores (build, render, export), most of it render
and export. STLs are deleted after export to keep the disk under its
allowance; nothing large is committed except the renders and the packs.

## File budget on the host

The site is served by two free Cloudflare Workers, 20,000 files each. A local
build on 2026-12-02 before this change: site Worker 18,273 files, shard
14,541 (`node platform/pages/cloudflare/split.mjs`). Per-piece GLBs would have
added about 700 files to the site Worker, so the models ship as 47 packs and
the viewer fetches its slice with an HTTP Range request (falling back to the
whole pack, cached, when the host ignores Range). The renders still add one
file per piece. Measure again before adding more files to `petal-and-wing/`.

## Try-on

Tested in headless Chromium with a fake camera fed MediaPipe's own sample
photo (`woman_hands.jpg`): the ring lands on the ring finger at true size;
studs land near the ear line. The placement offsets in `store/js/tryon.js`
(ring position along the finger, lobe offset, tiara height, pendant drop)
are heuristics from `jewelry/AR_TRYON.md` and still need tuning on real
photos and phones. The sign of the back-of-hand normal is unverified, so the
view has a "Flip" button.

## Next

- Close the adopted-branch drafts (PR #21050, PR #21141, PR #21245) once
  this lands: their set files are in it.
- Tune try-on on real phones; consider a `<model-viewer>` "view in your room"
  path for Android and iOS (needs a USDZ for Quick Look).
- Replace the planning exchange rate with the day's rate when quoting; add VAT
  once the business is registered (`config.json` `vatRegistered`).
- UK delivery prices: none are stated until the owner picks a service.

## Name and path (2026-12-05)

The owner asked for every mention of the earlier brand name removed. The brand
is Petal & Wing again, the folder is `ventures/petal-and-wing/` and the site
path `/petal-and-wing/`. The path used from 2026-12-02 to 2026-12-05 was never
deployed (the last successful site deploy, 2026-12-02 02:13 UTC, predates it),
so no redirect is kept (`MOVED_DIRS` is empty). Its old folder keeps
only `RETIRED.md`, `NOT-A-VENTURE` and the `LICENSE` it was published under,
which `check_venture_regression.py` and the risk review require.
