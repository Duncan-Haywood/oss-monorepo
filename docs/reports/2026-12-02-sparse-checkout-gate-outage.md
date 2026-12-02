---
kind: note
date: 2026-12-02
---
# 2026-12-02: the adversarial-gate outage, and a check that would have caught it

## What happened

PR #21211 narrowed the `adversarial-gate` verdict job in
`.github/workflows/priv-security-gate.yml` to a sparse checkout of `.github`
and `platform/ci`. That job's next step runs
`pip install --require-hashes -r platform/security/locks/pyyaml.txt`, which
is outside the sparse list. From about 03:20 UTC, every PR based on main
failed that required check with
`ERROR: Could not open requirements file: [Errno 2] No such file or directory`
(PR #21232, job 143201766849; PR #21255, job 143183259025).

The fix is one line, adding `platform/security/locks` to the sparse list
(PR #21267). It cannot go green by itself. The gate runs **main's** copy of
the workflow (`pull_request_target`, base checkout), so the fix PR fails the
same broken step. Only an admin merge of PR #21267, or turning off the
required check for a while, can break the deadlock. The owner was notified
by push on 2026-12-02 at about 07:05 UTC. By then, 26+ bet PRs had been quiet
for 2+ hours behind it (`roadmap_claim.py --bets`, "Finish first").

Verified here: a tree built from `git archive origin/main .github platform/ci
platform/security/locks` installs the hash-locked PyYAML pin. In that tree,
`gate.py finalize` starts and reaches its verdict logic. So PR #21267's
change is enough for that step, and `finalize` reads nothing else outside
those paths (it reads the job's artifacts and `platform/ci` only).

## The guard: `platform/ci/check_sparse_paths.py`

A static pass over every workflow. For each job with one sparse
`actions/checkout`, it lists the repository paths that later steps name in
`run:`, local `uses:` and `with:` values. It counts only paths that exist in
the tree, and it tries the step's `working-directory` first. It flags any
path that is outside the sparse list. It runs in under a second on 153
workflows (78 with a sparse checkout, 107 paths judged). On today's main it
reports exactly one read, the gate's
(`priv-security-gate.yml`, `adversarial-gate`, `platform/security/locks/pyyaml.txt`).
There are no false positives. `portfolio-validate.yml` now runs it with its
unit tests (`test_check_sparse_paths.py`, 7 tests). Because that workflow
runs the PR's own copy, the check catches the mistake in the PR that makes
it.

What it cannot see: paths built at run time, and paths a script reads from
inside another file. `sparse_checkout_verify.py` runs a workflow both ways to
cover those cases. Non-cone glob patterns, and checkouts into a `path:`, are
skipped rather than guessed at.

**Ordering:** the new step fails on main until PR #21267 lands. That is
intended, since it reports the live bug. This PR cannot merge before PR
#21267 anyway, because it waits on the same gate.

## A traffic question this run left open

`node platform/counter/bet-traffic.mjs` (2026-11-19 to 2026-12-02) shows
zero Web Analytics page views for the PayApps (`/payapps/*`) and Seller
Books (`/seller-books/*`) marketing pages. Over the same window, `/jobshop/*`
shows 12 and `/einvoice-preflight/` shows 10. All three sites are static
copies with no catalogue chrome. The main build sets no CSP on them, and
`site.json` beacon mode is `zone`, so Cloudflare should inject the beacon.
PayApps' own `public/_headers` has `script-src 'none'`, which would block the
beacon, but that file belongs to the site's separate deploy and is not copied
to marisstella.app. Neither the pages nor the first-party beacon (which does
not run on product sites) could be checked from this session, because the
proxy refuses marisstella.app. Next step: from a session that can fetch the
page, check the live response headers and HTML of
`https://marisstella.app/payapps/` for the beacon. If it is missing, every
front-door decision for bet #1 rests on a meter that cannot see the bet's
own site.
