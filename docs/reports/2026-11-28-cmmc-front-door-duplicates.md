---
kind: note
date: 2026-11-28
subjects: [cmmc, machine-shop-guides]
---
# CMMC front door: one topic, one site (2026-11-28)

Bet #4 (CMMC Workspace) has two front doors on one domain, `marisstella.app`:

- `/machine-shop-guides/` (`ventures/machine-shop-guides`), the free guides shared with bet #2;
- `/cmmc/` (`ventures/cmmc/apps/cmmc-site`), the product's own marketing site.

Parallel runs had built the same topic on both. On 2026-11-28 three slugs existed twice:

| Topic | Guides | Product site | Kept |
|---|---|---|---|
| How to submit your SPRS score | PR #20062 | PR #20053, same day | `/cmmc/` |
| CMMC Level 1 vs Level 2 | 2026-11-24 | yes | `/cmmc/` |
| SPRS score calculator | yes | yes | both, for now (below) |

Two pages on one domain for one search compete with each other. Neither gets the links, and a
search engine picks one, which may be the weaker.

## Which copy stayed, and why

- **SPRS submission.** The `/cmmc/` copy checks every quotation word for word against the saved SPRS
  guides (`fixtures/sprs/`, hashes pinned). The guides' copy said that when the only CAM requests the
  role, "nobody else can approve it" and you have to ask PIEE. SPRS's access guide says the reverse:
  "If there is only one CAM, and that CAM is requesting a role, the role will be automatically
  activated by PIEE." The guides' Cyber Reports step (the asterisk, the profile CAGE and the HLO in
  brackets) and its "register in SAM first" step were real gaps in the survivor. They were added
  with quotations from the same fixtures (`profileCage`, `asterisk`, `samHierarchy` in
  `src/sprs-submit.mjs`).
- **Level 1 vs Level 2.** Both are sound. The product site's copy is in the nav on every one of its pages, and the product site is where sign-up is. The guides' two unique sections
  ("What usually puts a small shop in Level 2 scope", "Two common mistakes") were added to it,
  with a link back to the guides' scoping worksheet.

The moved files are now redirect pages (`ventures/machine-shop-guides/moved.mjs`): noindex, a
canonical, a zero-second refresh and `location.replace`. That is the form `check.mjs`
(`isRedirectPage`) and `writing.mjs` (`foldedStub`) already treat as a redirect. They are out of the
guides' sitemap and llms.txt. All 37 links on guide pages and two in posts now point at `/cmmc/`.
`page.test.mjs` fails if a moved file drifts from `stub()`, comes back into the sitemap or
llms.txt, or gets linked again.

## Left: the two SPRS calculators

Both calculators are live, and that is the biggest overlap left ("SPRS score calculator" is the
main search for this bet). They were not merged this run because each has something the other
lacks:

- guides: the gap list sorted heaviest first, and a POA&M-starter CSV download; the SSP template
  reads its results;
- `/cmmc/`: it is scored by the server behind the Worker as well as in the browser, it is
  `SPRS_PATH` in `early-access.mjs`, and it is linked from nearly every page of the product site.

Next step: port the gap list and CSV to `/cmmc/sprs-score-calculator` (`src/sprs.mjs`,
`applyToPage`), point the SSP template's "score it" link at it, then add it to `MOVED`. Before you
build a CMMC guide on either site, `ls ventures/machine-shop-guides/*.html` and
`node ventures/cmmc/apps/cmmc-site/src/build.mjs && ls ventures/cmmc/apps/cmmc-site/dist` to check
that the topic is not already on the other one.
