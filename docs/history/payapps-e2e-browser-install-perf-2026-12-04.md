# payapps e2e: headless shell only, apt only when a library is missing (2026-12-04)

Perf track. Picks up item 1 of the "not changed" list in
[`bet-e2e-d1-migrations-perf-2026-11-30.md`](bet-e2e-d1-migrations-perf-2026-11-30.md).

## Reading

`ci_profile.py --runs 600 --steps 25` (2026-12-04, 20:05Z to 21:49Z window): `payapps CI` used
66.8 job-minutes in 52 jobs, third in the pool after `ventures tests` and `Portfolio validate`.
Its second-heaviest step was `pnpm exec playwright install --with-deps chromium` in
`payapps (browser e2e)`: 9.7 min over 13 jobs.

Per-job step times from the cached jobs API reading (13 jobs):

| | seconds |
|---|---|
| install step, typical | 14, 16, 18, 18, 18, 19, 20, 20, 24, 25 |
| install step, slow | 47, 71, 269 |

Two job logs split the step (`gh api .../actions/jobs/<id>/logs`):

| phase | job 145360217522 (typical) | job 145342295368 (slow) |
|---|---:|---:|
| apt (`--with-deps`: update, then 9 new font packages and 10 upgrades) | 12.9 s | 261.6 s ("Fetched 35.1 MB in 4min 5s (143 kB/s)") |
| Chrome for Testing download (186.8 MiB) | 3.1 s | 3.6 s |
| FFmpeg download | 0.4 s | 0.5 s |
| Chrome Headless Shell download | 2.3 s | 2.3 s |

The apt log says "already the newest version" for every library chromium loads (libnss3,
libatk, libcups, libgbm, libxkbcommon, ...). What it actually does is install fallback fonts
(IPA Gothic, WenQuanYi Zen Hei, Unifont, FreeFont, TLWG Loma, X11 font packages) and upgrade
libasound2 and mesa to newer point releases of libraries already present.

The suite runs headless with Playwright's default channel (`playwright.config.ts`: no `channel`,
no `headless: false`), so it launches chromium-headless-shell. The full Chrome for Testing build is
downloaded and never opened.

## Change

`apps/payapps/scripts/ci-install-chromium.sh`, called from the e2e job in place of the one-liner:

1. `playwright install --only-shell chromium` downloads the headless shell (and FFmpeg) only.
2. It runs `ldd` over every ELF executable and `.so` in `chromium_headless_shell-*`, with the
   browser directory on `LD_LIBRARY_PATH`. This is the check Playwright itself makes at launch
   (`validateDependenciesLinux`).
3. It runs `playwright install-deps chromium` only if a library is missing, so a different runner
   image (or the self-hosted `vars.CI_RUNNER`) still gets the libraries.

## Verification

- Locally, `CHECK_ONLY=1` against `/opt/pw-browsers` (chromium_headless_shell-1243, the build CI
  downloads) reports every library present.
- Negative case: a test binary linked against `libfakepw.so` passes while the library sits in the
  browser directory, and is reported missing (exit 1) once it is removed.
- PR #21595's own `payapps (browser e2e)` job (145400772973) ran the full suite with the new
  step: "every library the headless shell links against is present; apt skipped", then
  "10 passed (1.3m)" with no retry. **The install step took 3 s** (22:12:11 to 22:12:14Z), against
  14 to 25 s typical and up to 269 s before. The whole job took 100 s, against 107 to 373 s in the
  reading.

What could differ: the fallback fonts are no longer installed. The suite's text is Latin,
rendered with Liberation and DejaVu (already on the image). No spec compares screenshots against
a baseline (`09-job-cost-phone.spec.ts` saves screenshots and asserts nothing on their pixels), so
a CJK or Thai glyph rendering as tofu cannot change a result. A spec that adds such text and
measures its width would need the fonts back (drop the script and restore `--with-deps`).

## Saving

Measured: 3 s per job, down from a median of 19 s. That is about 16 s of a typical ~19 s step (apt 12.9 s and Chrome for Testing 3.1 s), and the slow-mirror
tail goes away (3 of 13 jobs took 47 to 269 s). Over the reading's 13 jobs that is about 9 of the
9.7 job-minutes.

## Not changed, ranked for the next run

1. **`shed-designer-browser.yml`, `distribute-shorts.yml` and `priv-portfolio-pages.yml`** run the
   same `--with-deps` install. The shed suite's `renders.test.mjs` compares committed renders, which
   fonts can change, so it needs its own proof before dropping apt. `priv-*` is owner tier.
2. **Caching `~/.cache/ms-playwright`**: the remaining download is about 2.8 s, about what a cache
   restore of the same 100+ MB costs. Not worth a cache key.
3. Items 2 to 4 of the 2026-11-30 list (Playwright's `GitCommitInfo` 3 s timeout, vite dev cold
   start, the phone-width spec) still stand.
