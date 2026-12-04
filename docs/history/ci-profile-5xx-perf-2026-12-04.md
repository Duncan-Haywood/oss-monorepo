# ci_profile survives a 502 on one run (2026-12-04)

Perf track, `Prompt-Version: perf/0`. Item 2 of the perf prompt ("a fresh
reading of the runner pool") could not be taken: the tool died.

## The reading that failed

`python3 platform/ci/ci_profile.py --runs 600 --top 15` exited 2 three times
in a row (also with `--runs 300`), each after ~37 s:

    error: GET .../actions/runs/47237154086/jobs?per_page=100 failed: HTTP 502

The same URL fetched alone (`gh api`, and `http_api` from a one-off script a
minute later) answered 200 with one job. Inside the 8-way parallel read it
answered 502 every time. `http_api` retried truncated bodies and resets but
raised on the first HTTP error of any code, and `fetch` let that one run's
error discard the other 599 runs' jobs.

## The change

- `http_api` retries 500/502/503/504 twice, sleeping 1 s then 2 s
  (`RETRY_STATUSES`); a 4xx still fails at once (a 403 on quota is not
  worth repeating).
- `fetch` leaves out a run whose jobs still fail after the retries, prints
  `ci_profile: left out run <id>: <reason>` on stderr, and says so in the
  window line (`(600 runs, 19 unreadable and left out)`). If more than 5% of
  runs fail (`MAX_UNREADABLE_SHARE`) it fails as before rather than print a
  table built on what was left.
- Four tests in `platform/ci/test_ci_profile.py`: 5xx retried with the
  back-off, 4xx not retried, one unreadable run left out and reported, too
  many unreadable fails.

## Before and after

| | before | after |
|---|---|---|
| `--runs 600 --top 15` | exit 2 after 37 s, no table (3 of 3 tries) | exit 0 after 5 m 13 s, 581 of 600 runs read |
| runs left out | all 600 | 19 (3.2%), each named on stderr |

Same answers: on runs that read cleanly nothing changes (the existing 19
tests pass unchanged; `pytest platform/ci/test_ci_profile.py`: 23 passed).

## The reading it produced (600 runs, 2026-12-03 22:14 to 2026-12-04 00:51 UTC)

637.3 job-minutes; checkout 212.2 (33%), set-up/tear-down 24.4. Owner tier
(priv-*) 362.8 min, 57% of the pool, CodeQL 235.9 min alone.

Agent-changeable, ranked, **not changed by this run** (next run's targets):

1. **Portfolio validate**, 66.2 min / 21 jobs, median 226 s, 25% checkout;
   heaviest step "Local workflow-runner unit tests" (3.2 min).
2. **ventures tests**, 64.3 min / 24 jobs, median 190 s, 28% checkout;
   `node --test in each touched venture` 35.2 min total.
3. **payapps CI**, 52.1 min / 52 jobs (median 35 s, 14% set-up);
   `pnpm test:e2e` 13.2 min.
4. **Portfolio Pages site build**, 24.0 min, 43% checkout.
5. **Page integrity** 63% checkout, **proposal module CI** 73%, **Link
   contrast** 63%, **Doc references** 54%: short jobs where the clone is most
   of the cost (read each workflow's checkout comment first; some full
   clones are deliberate).

The window is ~2.5 h of runs, so 600 runs is a short sample; `--runs 1500`
would widen it at ~2.5x the API calls (mind the hourly REST quota noted in
the tool's docstring).
