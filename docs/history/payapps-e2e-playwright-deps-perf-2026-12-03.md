# payapps e2e: Chromium's system packages only when a library is missing (2026-12-03)

Perf track, bet #1 (payapps). Claim `payapps-e2e-playwright-deps`.

## Reading

`ci_profile.py --runs 600 --top 20` (window 2026-12-02 23:18Z to 2026-12-03 01:18Z): `payapps CI`
was the third-largest workflow an agent may change, at 51.0 job-minutes. Its heaviest step was
`pnpm exec playwright install --with-deps chromium` at **26.1 min across 6 jobs** (median 31 s),
more than `pnpm test:e2e` (6.6 min across 7).

Step durations from the REST jobs API, `payapps (browser e2e)` in the last 40 `payapps-ci.yml` runs
(37 jobs that ran the step):

| | seconds |
|---|---:|
| total | 2298 |
| median | 22 |
| range without the two outliers | 13-48 |
| job 143910583212 | 761 |
| job 143897005691 | 714 |

The two outliers were 64% of the step's time over those 37 jobs.

## What `--with-deps` was doing

Log of job 143910583212 (runner image Ubuntu 26.04 "resolute"): apt found **every** runtime library
Chromium needs already installed (`libnss3`, `libatk*`, `libcups2t64`, `libxkbcommon0`, `libgbm1`
... "is already the newest version"). What it still did:

- `apt-get update` (5.4 MB of indexes, 15 s);
- installed 9 packages the specs never use: `fonts-freefont-ttf`, `fonts-ipafont-gothic`,
  `fonts-tlwg-loma-otf`, `fonts-unifont`, `fonts-wqy-zenhei`, `xfonts-*`;
- upgraded 10 mesa, libdrm and libasound packages that were already present.

35.1 MB fetched "in 12min 13s (47.9 kB/s)" from `azure.archive.ubuntu.com`. On a normal day the same
work takes 10-40 s; when the mirror is slow, the job waits on it.

## Change

`payapps-ci.yml`, e2e job: `playwright install chromium` without `--with-deps`, then `ldd` every
executable `chrome*` or `headless_shell` file under the browsers path. If any line says
`not found`, the step prints the missing libraries and runs `playwright install-deps chromium`
(the old behaviour). It also falls back to `install-deps` if it finds no browser binary at all, so
an empty or moved browsers path cannot pass the probe by accident. A different runner image (or `vars.CI_RUNNER` pointing elsewhere) that lacks a
library therefore still gets it; only the redundant apt work is gone.

Probe checked in a cloud session, three cases: against Playwright 1.63's browsers in
`/opt/pw-browsers` it reports nothing missing; against a test binary linked to a deleted
`libpwfake.so` it reports `libpwfake.so => not found` and takes the install branch; against a path that does not exist it also takes the install branch.

## Verification

The fonts `--with-deps` added are CJK, Thai, unifont and X bitmap fonts. The specs' text is Latin,
which renders in the image's own fonts (Liberation, DejaVu) either way, and no spec compares
screenshots; `03-phone-width` and `09-job-cost-phone` measure overflow, so they are the ones that
would show a font change. The proof is this PR's own `payapps (browser e2e)` run: same 10 specs,
same assertions, same browser build.

**After** (this PR's first push, job 143928731888, same runner image):

| | before | after |
|---|---:|---:|
| install step | median 22 s (13-48 s, tails 714 and 761 s) | 7 s |
| `pnpm test:e2e` | 88-119 s (2026-11-30 write-up) | 85 s |
| specs | 10 | 10 passed, no retry |

The probe found the browsers in `/home/runner/.cache/ms-playwright` and printed "Every library the
browser links is already on the runner.", so no apt step ran. The step now downloads Chromium,
the headless shell and FFmpeg, and nothing else. It no longer depends on the Ubuntu mirror, which is
where the 12-minute tails came from.

Expected saving: about 15 s per e2e job on a normal day, and up to 12 min on a slow-mirror day.
Measured over the 37 jobs above, the step would have taken about 260 s (37 x 7 s) instead of 2298 s.

## Not changed, ranked for the next run

1. **PR #21394 (`--only-shell`, git probes off)** is open and touches the same line. Whichever
   lands second keeps both: `playwright install --only-shell chromium` followed by this probe.
2. **`shed-designer-browser.yml`, `distribute-shorts.yml`** run `install --with-deps chromium || install chromium`;
   the same probe would apply. Not bet workflows, so left alone here.
3. **Caching `~/.cache/ms-playwright`** saves only the browser download (about 6 s, and less with
   `--only-shell`); not worth a cache entry per lockfile.

## Re-landed together with PR #21394 (2026-12-03)

Neither this PR (#21407) nor PR #21394 (`--only-shell` and `captureGitInfo` off) could merge: the
three required gate checks (`risk-review`, `security-scan`, `adversarial-gate`) never reported on
their heads, so the merge API answered "3 of 6 required status checks are expected", although
every check that did run was green. Both touched the same install line. The re-land keeps both:
`playwright install --only-shell chromium`, then the `ldd` probe above. Checked locally against a
browsers directory holding only `chromium_headless_shell-1243`: the probe finds
`chrome-headless-shell` and reports no missing library, so the shell-only install keeps the
probe's no-apt path. The re-land PR's own `payapps (browser e2e)` job is the end-to-end check.
