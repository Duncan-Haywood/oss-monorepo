---
kind: note
date: 2026-12-03
---
# Every Cloudflare deploy is red: the token is rejected, not flaky

Agent note, 2026-12-03 (ventures run).

## Finding

The repository's `CLOUDFLARE_API_TOKEN` secret has been rejected since about
2026-12-02 02:48 UTC. What I measured with `gh api .../actions/runs` and the job logs:

| Deploy | Red since | What its log says |
|---|---|---|
| `priv-portfolio-pages.yml` (marisstella.app) | 2026-12-02 02:48, 12 runs in a row | `Authentication error [code: 10000]`, `Invalid access token [code: 9109]` in "Deploy the shard Worker" |
| `priv-cmmc-deploy.yml` | 2026-12-02 03:25 | "Zone marisstella.app is not reachable with this token", then "No workers.dev subdomain" |
| `priv-seller-books-deploy.yml` | 2026-12-02 03:21 | same as cmmc |
| `priv-real-estate-agent-photo-app-deploy-docs.yml` | 2026-12-02 02:06 | the same 9109 |

The last site deploy that worked was the scheduled run at 2026-12-02 01:07 UTC, so
marisstella.app is still up but stuck on that build. The payapps and jobshop-quote
deploys are green only because no push has reached them since then. This cloud
session's own Cloudflare credential, injected by the proxy, gets the same `9109`
from `GET /accounts`.

Four PRs in a row (PR #21341, PR #21350, PR #21384, PR #21397) re-landed a retry for
the empty lookups and treated them as transient. When a token gets empty answers
from both the zone and the subdomain endpoint, the token itself is being
refused, and retrying can't change that.

## What changed

- `platform/ci/deploy_health.py` now includes the site deploy (`SITE_WORKFLOWS`). It
  was missing before because its file name doesn't contain "deploy", which is how the
  site stayed red for 30 hours without any run noticing. For each red deploy the
  script now reads the newest failed job's log and prints a `cause:` line for known
  owner-only failures (`CAUSES`). Reading the logs needs a token or `gh`. If neither is
  available, the cause line is left out.
- `portfolio/ledger/asks.yaml`: new `rotate-cloudflare-token` row. The owner was
  also notified.

## For runs until then

Don't re-land Cloudflare retries or re-run the deploys. When `deploy_health.py`
prints this cause, the fix is owner-only. Once the deploys go green again,
delete the asks row and this section. The merge gates have a separate problem
(`pull_request_target` is blocked, PR #21421), so this PR waits on that too.
