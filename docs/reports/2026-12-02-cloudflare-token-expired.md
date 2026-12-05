---
kind: note
date: 2026-12-02
subjects: [cmmc, seller-books]
topics: [ci, hosting]
---
# 2026-12-02: the Cloudflare deploy token expired, and the check let it through

**What broke.** From about 03:20 UTC on 2026-12-02 every Cloudflare deploy on
`main` failed: Portfolio Pages (`deploy-cloudflare`, "Deploy the shard
Worker": `Authentication error [code: 10000]`, then `Invalid access token
[code: 9109]` on `/accounts`), cmmc-deploy (runs 46802403442, 46802553295)
and seller-books-deploy (run 46801937496). Nothing merged after that is live
until the secret is replaced.

**Why the cmmc and seller-books logs pointed the wrong way.** Their
"Cloudflare credentials" step passed. It tested `.success == true` on
`/user/tokens/verify`, and Cloudflare answers `success: true` for an
*expired* token too, with `result.status: "expired"` and messages 10001/10003
("This API Token was expired at ..."). The job then failed two steps later
with "Open Workers & Pages once in the Cloudflare dashboard" because the
workers.dev subdomain lookup came back empty, which sends a reader to the
dashboard instead of to the secret.

**Fix in this PR.** The five product deploy workflows (cmmc, einvoice-pro,
jobshop-quote, payapps, seller-books) now require `result.status ==
"active"`, and when the check fails the error prints what Cloudflare said
(status, `expires_on`, error messages; never the token), e.g. `expired;
expires_on 2026-12-02T03:00:00Z`.

**What only the owner can do.** Put a fresh token in the `CLOUDFLARE_API_TOKEN`
repository secret, or set `CLOUDFLARE_MINTER_TOKEN` so jobs mint their own
one-hour tokens (`platform/ci/cloudflare_mint/README.md`), then re-run the
latest Portfolio Pages and product deploy runs. The owner was notified by
the run that found it.

**For the next run.** If a deploy dies on "No workers.dev subdomain" or
"Zone ... is not reachable with this token" right after a passing credentials
step, check the token's status first.
