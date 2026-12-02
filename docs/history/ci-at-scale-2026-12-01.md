# CI/CD at the scale the repository now runs (2026-12-01)

The owner, 2026-12-01, after noticing the live site lagged `main`: "we
really need to fix the cicd system ... adjust cicd practices for the scale at
which we are running", meaning about 16 PRs an hour, sometimes more, and
bursts of 100-300 agents working on the repository for a short time. This
note records what was measured that evening, what one PR changed, and the
practices proposed for the rest. It builds on the morning's
[`ci-queue-2026-12-01.md`](ci-queue-2026-12-01.md) (the security gate's
re-runs) and [`../reports/2026-12-01-venture-fast-lane.md`](../reports/2026-12-01-venture-fast-lane.md)
(CodeQL scoped to touched ventures).

## Measured (23:00Z-23:30Z, GitHub REST API)

**The deploy works, but it is slow.** It does not fail.

- Last green deploys: 21:09Z (push) and 21:46Z (schedule).
- 87 of the last 100 push runs of `priv-portfolio-pages.yml` show
  `cancelled`. That is the concurrency group replacing the one pending run
  with a newer one, so the next deploy builds the newest `main`. No merge is
  lost.
- The 21:46Z scheduled run took 80 minutes from start to finish. Its jobs
  ran for about 13 minutes in total. The rest of the time each job was
  waiting for a hosted runner:

| Job (run 46752590307) | Waited for a runner | Ran |
|---|---|---|
| gate | 23 min | 5 s |
| web-analytics | 12 min | 8 s |
| build | 11 min | 7.5 min |
| deploy-cloudflare | 9 min | 3 min |
| deploy (GitHub Pages redirects) | 6 min | 1.5 min |

Each job in a serial chain waits in the shared queue again. A five-job
chain therefore pays the queue wait five times. `ci_starvation.py` found no
job that failed for lack of a runner. Every job ran in the end.

**The pool.**

- At 23:24Z, 178 runs were queued repository-wide, 44 of them `Security
  gate`.
- In the jobs profile (`ci_profile.py --runs 400 --all`), at most about 40
  jobs ran at the same time on GitHub-hosted runners. That looks like the
  account's concurrent-job cap.
- In a quieter 22-minute window, 243 jobs used 264 runner-minutes. 96 of
  those minutes (36%) were `actions/checkout`. The working tree is 2.5 GB
  in 91,350 files. Of that, 614 MB is `.mp3`, about 680 MB is `.json` and
  `.jsonl` data, and `research/` (paused) is 798 MB.
- Per PR, the fast-lane report measured about 48 check runs and 75-87
  runner-minutes.

**What the arithmetic says.**

- About 40 runners give about 2,400 runner-minutes an hour.
- 16 PRs an hour at about 80 runner-minutes each is about 1,300, plus the
  runs on `main`.
- On `main`, every verification workflow keeps at most one run going and one
  pending: GitHub replaces older pending runs in a concurrency group. So
  `main` adds a bounded amount. Steady state therefore fits, with little
  headroom.
- A burst of 100-300 agents opening PRs needs 8,000-24,000 runner-minutes.
  That is 3-10 hours of backlog at full capacity, and every queued job
  delays the deploy chain behind it.
- GitHub Actions has no job priority, so the deploy cannot jump that queue.

## Changed in this PR

`priv-portfolio-pages.yml`:

- **The `web-analytics` job is folded into `gate`.** The two jobs ran for
  13 seconds combined but waited 35 minutes in the queue. The deploy chain
  is now four jobs deep (gate, build, deploy-cloudflare, then the redirects),
  and every PR run of the workflow uses one runner job fewer.
  - The security boundary is unchanged. The Cloudflare credentials stay out
    of `build`, which runs every venture's code. Only the public analytics
    site token crosses over, as a job output.
  - `gate` now has `contents: read`, the permission `web-analytics` had, for
    the sparse checkout of `platform/analytics`. Its timeout went from 2 to
    5 minutes, the old `web-analytics` cap.
- **Superseded pull request runs are cancelled.** A pull request run gates
  only its own commit, so a newer push to the same branch makes it worthless.
  `cancel-in-progress` is now true for `pull_request` runs only. On `main`
  and on the schedule it stays false, so a deploy is never cut off half-way.

`priv-conflict-markers-ci.yml` and `platform/ci/check_conflict_markers.py`:

- **A pull request no longer checks out the tree.** The job clones two
  commits, blob-less, with only `platform/ci` checked out, and runs
  `check_conflict_markers.py --changed HEAD^1`. That reads only the files
  the merge commit changed, straight from git objects. A marker in the merge
  commit can only be in a file that differs from its first parent (the
  base). Every other file is byte-identical to the base, which the push run
  on `main` still scans whole. If git cannot list or read a changed file,
  the check fails.
- In a local simulation (`git clone --depth 2 --sparse`, then
  `sparse-checkout set platform/ci`), the working tree was 6.2 MB instead of
  2.5 GB, and the check and its 16 unit tests passed. The checkout had been
  59 of the job's 75 s median.
- The same shape applies to any check that judges only what a PR changes.
  `ci-policy` does not fit as written: it checks that files named in
  workflows exist anywhere in the tree.

## Practices proposed for the scale

Ranked by queue time saved per unit of risk. Items 1 and 2 are in-repo work
for later runs. Item 3 needs the owner, because it spends money.

1. **Keep the deploy chain short, and put nothing in front of it.**
   - Every job added to `priv-portfolio-pages.yml`'s push path costs one more
     queue wait, so a new deploy step goes into an existing job.
   - `build` and `deploy-cloudflare` stay separate on purpose: build runs
     untrusted-ish venture code, while deploy holds the Cloudflare token.
     Merging them would save another queue wait. Do it only if the
     credential boundary moves with it (for example, a deploy token that can
     only upload this one Worker).
2. **Tier the checks.**
   - On a pull request, run the six required gates plus affected-only tests.
     Venture workflows are already path-filtered, and CodeQL is
     venture-scoped since this morning.
   - The heavy whole-repository suites (the Pages `test` job,
     `portfolio-validate`'s full suites, full CodeQL) run on `main` after the
     merge, coalesced as above, and on the schedule. A break there is fixed
     forward.
   - This matches "ship without review ceremony; fix forward" in `CLAUDE.md`.
     It also bounds a burst's cost per PR to the cheap tier.
   - The morning's note lists the two not-yet-safe cuts and why: the Pages
     `test` job walks `ventures/`, and the CodeQL category rule.
3. **More runner capacity (owner decision: costs money, needs an account).**
   - Even a perfect per-PR diet does not absorb 300 agents in an hour.
   - The options are a GitHub plan with a higher concurrent-job cap, or a
     third-party runner provider billed per minute. All jobs already route
     through `vars.CI_RUNNER`, so the switch is one variable.
   - Fork PRs route to `ubuntu-latest` whatever the variable says, so a
     self-hosted or third-party runner never runs fork code.
   - An open quality-audit item (`2026-11-10-github-workflows.json#3`) notes
     that the variable still names the retired self-hosted runner in
     comments. Read it before setting the variable.
4. **A smaller checkout.**
   - Checkout is about a third of all runner time, and the tree is 2.5 GB.
   - Moving the podcast `.mp3` files (614 MB) to object storage served from
     the site, and the paused `research/` datasets out of the default tree,
     would cut every job's checkout. It would also cut every agent session's
     clone.
   - That is a larger migration: the Pages build serves the audio. It needs
     its own PR and a check that no page breaks.
5. **Agents pace themselves in a burst.**
   - When `ci_starvation.py` or the queue depth shows the pool saturated, a
     run that has only optional work should batch its pushes. Push once when
     the PR is ready, not after every commit: each push re-queues about 48
     checks.
   - `land_pr.py checks --wait` already backs off. The missing piece is a
     queue-depth reading at the start of a run.

## Second pass: CodeQL (pull requests)

The check runs of PR #21211's head show where a typical non-venture PR's
runner time goes. CodeQL took 2,279 of roughly 3,900 job-seconds: 1,542 s
for javascript-typescript, 632 s for python and 105 s for actions. That PR
changed no JavaScript at all.

`platform/security/codeql_scope.py` now adds two cuts for every pull
request, on top of the venture fast lane:

- **A language with no changed file analyses only the anchor folder.**
  `codeql_gate.py` judges only the lines a PR changes, so with none in that
  language there is nothing to judge. The category still uploads, so the
  ruleset's `code_scanning` rule is satisfied. HTML, Vue and template files
  count as JavaScript, and a deleted file counts as touched.
- **`research/` goes into `paths-ignore` unless the PR touches it.** The
  research portfolio is paused and holds about two thirds of the Python
  (9,151 files).

Every push to `main` and the weekly run still analyse the whole tree. A
flow from changed code into unchanged research code is therefore still
reported, one merge later, into the `security-alerts` queue. `actions` is
never scoped. 17 unit tests cover the cases.

## The longer plan (owner, 2026-12-02: "optimize the system significantly ... persistent runners etc.")

Ranked by measured runner time saved.

1. **Persistent self-hosted runners with a warm git mirror.**
   - Checkout and setup are a third or more of every job. A runner that
     keeps a local mirror fetches a few MB per job, not the 2.5 GB tree.
   - Same-repository PRs and `main` would use these runners. Fork PRs stay
     on `ubuntu-latest`, which every `runs-on` expression already does.
   - Lives in `platform/aws` once the account applies stacks. The repository
     going private would remove the fork question entirely.
2. **One job for the small always-on gates.**
   - `ci-policy`, `control-plane`, `conflict-markers`, `risk-review` and the
     cheap scanners each pay a queue wait, a checkout and a toolchain setup
     for seconds of work.
   - One job could run them all after one sparse checkout and post each
     required check run by name.
   - The language for a consolidated runner (Python with no installs, or a
     single Rust binary) is secondary. The checks' own logic takes seconds;
     the savings are the jobs that disappear.
   - The required-check names stay. The gate scripts that run main's copy
     keep doing so.
3. **`portfolio-validate` affected-only** (the morning note's candidate 2).
4. **A smaller tree.** Move the 614 MB of `.mp3` files to object storage
   served by the site.
5. **The Pages `test` job:** split its builder suite so a venture-only PR
   runs only the part that walks `ventures/`.

## Verification

- `python3 platform/ci/validate_workflows.py`: all 153 workflow files valid.
- `pytest platform/ci/test_validate_workflows.py test_publish_surface.py
  test_pages_state.py test_unwired_checks.py test_pin_actions.py
  test_run_workflow_locally.py`: 570 passed.
- The deploy itself is verified by the first push run after the merge. The
  PR's own run skips the Cloudflare steps (`github.event_name !=
  'pull_request'`).
