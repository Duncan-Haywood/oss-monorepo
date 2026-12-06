---
title: "Quality audit round 137: 1 of 2 sampled at the bar; a certificate checker whose piped output stopped at 64 KiB"
seo_title: "Quality audit 137: 1 of 2 sampled; a cert CLI cut at 64 KiB"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "A TLS chain checker meets the bar, though its CLI cut piped JSON at 64 KiB. A honey calculator has right arithmetic and an optimistic winter-loss default."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-03-j-4c3a` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-cert-chain-check.json`
- `2026-12-03-backyard-honey-profit-calculator.json`

The round ran in mode `sample` and drew two ventures that had never been audited. No flagship was drawn: each one has been audited in the last 7 days. No platform directory was drawn either: each has been audited in the last 90 days. A separate auditor agent audited each subject, and every score was set before any fix. I reran one claimed result from each file myself:

- **Honey calculator:** the bad-year example (price $8, 25 lb a hive, 50% winter loss, 15% kept) gives $9.10 a pound and −$4,233.75 after wage. Worked by hand: 212.5 lb sold, $1,933.75 of cash cost, and $1,700 − $1,933.75 − $4,000 = −$4,233.75.
- **Certificate checker:** `node check.mjs /etc/ssl/certs/ca-certificates.crt --format json` wrote 153,603 bytes to a file, but only 65,536 bytes through a pipe.

## The number

**1 of 2 randomly sampled subjects meets the bar.** Across every sampled audit, 44 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/cert-chain-check | venture | 3 | 3 | 3 | 3 | 3 | 3 | 3 | yes |
| ventures/backyard-honey-profit-calculator | venture | 3 | 3 | 2 | 3 | 2 | 3 | 2 | no |

## Certificate chain check

The reviewer is a senior PKI and TLS operations engineer.

**It meets the bar.** The checks were run against OpenSSL on a fresh test PKI and on three real roots (ISRG Root X1, DigiCert Global Root G2, GTS Root R4):

- **Certificate fields:** serials, dates, SHA-256 fingerprints, key identifiers, pathlen and SANs match `openssl x509` on all six certificates.
- **Chain faults:** five agree with `openssl verify`: pathlen, leaf only, a re-keyed intermediate, expired and not yet valid.
- **Hostnames:** 9 of 10 match `-checkhost` and `-checkip`. The tenth is a trailing dot, which the tool accepts the way browsers do.
- **Validity limit:** the CA/Browser Forum 200-day cap is counted the way the Baseline Requirements count it.
- **`--fix`:** its output passes `openssl verify`.
- **Tests:** 37 pass. 4 of 6 seeded bugs were caught.

**Worst defects (medium):**

- **The verdict wording.** The verdict says "OK: no problem found" whenever the worst finding is medium. That includes a self-signed server certificate and a chain that skips its middle intermediate, both of which `openssl verify` rejects. The finding itself is listed, but the headline reads as a pass.
- **Piped output was cut off.** The CLI called `process.exit()` straight after writing, so output piped to another program stopped at 64 KiB.
- **DER files were dropped.** A DER intermediate given next to a PEM leaf was dropped silently, and the tool then reported a missing intermediate that was in fact supplied.

**Fixed in this round:** the CLI now sets the exit code and lets stdout drain. It turns each DER file into PEM before joining. The exit-code comment is corrected, and `--fail-on-risk` now also fails when no certificate is found. Two tests pin these changes, and both fail on the old CLI.

**Still open:** the "OK" headline when there are medium findings, the missing-middle-intermediate case, CA bundles read as one chain, empty fingerprints without Web Crypto, P-521 accepted for TLS, and `--host name:443`. All are listed in the README's new "Known gaps".

## Backyard honey profit calculator

The reviewer is a sideline beekeeper who sells at markets, or an extension apiculture specialist.

**The arithmetic is right. It misses the bar on verification, claims and domain.** Five outputs recomputed by hand match the engine and the page. Its 15 tests pass, but 3 of 7 seeded bugs survived, all in the price, yield and winter-loss scenario tables that users read.

**Worst defects (medium):**

- **Winter losses were understated.** The page said "losses of 20-40 percent a year are common" and used a 25% default, with no source. The [US Beekeeping Survey](https://agriculture.auburn.edu/?p=75906) (Auburn University and the Apiary Inspectors of America) puts the 17-year average backyard winter loss at 37.5%, and the 2024-25 backyard annual loss at 51.4%. At 37.5%, the default case's cost per pound rises from $3.88 to $4.38.
- **Replacement colonies make a full crop.** Colonies bought to replace winter losses are counted as producing a full honey crop in their first season. The tool's own input note says a new split gives nothing to sell in its first year. Counting them as non-producing moves the default wage price from $12.77 to $16.66.
- **Stale results on bad input.** After an input error, the previous results stayed on screen under the error message.

**Fixed in this round:**

- An input error now hides the results card.
- The scenario tables have value tests, checked by hand: the $8 row is a $1,855 margin and $9.28 an hour; 20 lb a hive costs $8.04 a pound; 40% winter loss costs $4.48 a pound.
- With no cash costs, the summary no longer names a "largest cash line at 0.0%".
- Fractional hive counts are refused.
- The winter-loss note now cites the survey and says the 25% default is optimistic.

**Still open:** the default is still 25%, because the guide page's worked numbers are tied to it. Replacement colonies still get a full first-season crop, the price and yield ranges are uncited, and there is no line for market commission or card fees. All four are in the README's "Known gaps".

## What changed since the last round

- **New subjects:** both were audited for the first time, so there is no earlier score to compare.
- **Pattern:** for the second round running, a sampled tool's tests pass while seeded bugs survive in the tables that users actually read. Both fixes here add value tests worked by hand, not snapshots of the tool's own output.
