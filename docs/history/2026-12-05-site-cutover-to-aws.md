---
kind: report
topics: [hosting, aws]
date: 2026-12-05
---
# 2026-12-05: marisstella.app moves from Cloudflare Workers to AWS CloudFront

An agent ran the cutover inside the owner's credential window (a Cloudflare
token expiring 2026-12-06 03:00 UTC; AWS through the owner's IAM Identity
Center sign-in, permission set `OwnerAdmin`, 4-hour sessions). DNS stays on
Cloudflare; its records now point at CloudFront.

## What moved

| Host | Before | After |
|---|---|---|
| `marisstella.app` | Worker `monorepo-projects-site` (custom domain) | CloudFront `E24ZN0F2I9NEKN`, S3 `marisstella-site-<shared-infra>` |
| `www.marisstella.app` | no record (NXDOMAIN) | CloudFront, 301 to the apex |
| `grants.marisstella.app` | Worker `grant-autopilot` (301 to `/grants/`) | CloudFront host redirect, 301 to `/grants/` |

The cutover's verify: health from AWS on every host, every sitemap URL 200
from AWS, `tofu plan` against Cloudflare zero changes. Not moved: the paid
apps on their own subdomains (cmmc, payapps, jobshop-quote, seller-books,
grants-demo) stay Cloudflare Workers until their own `apps.d` entries; the
four SaaS-starter products in `apps.d/products.json` have no AWS deployment
yet.

## Steps, in order

1. `stacks/site` phase 1 had been applied by hand on 2026-12-02 (state in
   the shared-infra bucket `<shared-infra>-site-bootstrap-state`, us-east-2,
   key `site/terraform.tfstate`); never in CI's apply list.
2. `stacks/dns` applied (same bucket, key `dns/terraform.tfstate`): the
   Route 53 zone, not authoritative. `records.json` from `cf_export.py`.
3. `stacks/site` phase 2: ACM certificate for apex, www and grants; its three
   validation CNAMEs added in Cloudflare (DNS only); CloudFront aliases.
4. A fresh build of `main` published with `deploy/publish.mjs` (2,898
   uploaded, 316 deleted).
5. `cutover.py`: export, prepare, switch and verify for `site`, then
   `grants-redirect` (single-account mode with the shared-infra session;
   run state in the same bucket; `CUTOVER_ROLE_PROFILES` for the SES check
   in the apps account).
6. `site-publish` now trusts GitHub's immutable OIDC subject too, and
   `priv-portfolio-pages.yml` gained `deploy-aws`, so every merge publishes
   to CloudFront.

## What went wrong

- **About 5 minutes of 522/530 on the apex (22:4x UTC).** The switch's apply
  deleted the Worker custom domain and created the CNAME in one go;
  Cloudflare removes the Worker's DNS record a few seconds after the delete,
  so the create was refused (error 81062), and the rollback ran only when
  the dns step had finished, so it left the apex with no route. Restored by
  hand (the same custom domain, recreated through the API). Fixed: the
  switch retries 81062, the rollback always reverts.
- Two more attempts switched cleanly and were rolled back by this session's
  own network: `www.marisstella.app` was not on its egress allowlist, then
  one request got no answer. Fixed: HTTP checks retry a request that got no
  answer (status 0); real HTTP errors still fail.
- Gates that could never pass on fresh state: `terraform_data.inputs` is
  always a create (now ignored as state-only); the Email Routing catch-all
  was imported twice (it is listed among the rules).
- `tofu test` crashes on import blocks; the generated imports are now gated
  on `var.adopt`, like `switch.tf`'s own.

- **`/grants/` answered 404 for about 15 minutes, and `/petal-and-wing/`
  lost its 301.** The Cloudflare router did more than serve files: it passed
  `/grants/*` to the Grant Autopilot Worker (a service binding) and
  redirected renamed directories (`MOVED_DIRS`). The cutover's crawl checks
  sitemap URLs only, and `/grants/` is not in the static sitemap. Fixed:
  CloudFront sends `/grants/*` to the Worker on a new origin-only custom
  domain, `grants-app.marisstella.app` (`app_origins`), and the viewer-request
  function does the `MOVED_DIRS` redirect (`moved_dirs`). Main brought
  `/petal-and-wing/` back as its own pages the same night (#21258), so the
  stack's default is now empty; the live distribution kept the redirect
  (applied with `-var`) until the first `deploy-aws` publish carried those pages
  (removed 2026-12-06 about 07:03 UTC). Lesson for the
  paid apps' moves: diff the old router's behaviour, not just the sitemap.

## What is left

- Done early, on 2026-12-06 at the owner's ask ("lets move everything we can
  over tonight"), instead of after the seven-day cool-off: the shard Worker
  is deleted, `monorepo-projects-site` is now only a 301 from its workers.dev
  address to marisstella.app (`platform/pages/cloudflare/redirect.mjs`), and
  `priv-portfolio-pages.yml` no longer deploys to Cloudflare (IndexNow moved
  to `indexnow-manifest` and `announce-indexnow` around `deploy-aws`). Rolling
  the site back to Workers now means redeploying the old router from git
  history, not a DNS flip.
- Staying on Cloudflare on purpose: DNS and the domain (Cloudflare is the
  registrar, which requires its DNS), Email Routing and `marisstella-mail`,
  and `monorepo-projects-edge` (the feedback and page-view API the site calls
  at its workers.dev address; it has a D1 database, so it moves like a paid app).
- **`deploy-aws` cannot sign in yet (found 2026-12-06 06:10 UTC).** Every
  CI publish since the merge failed at "Publish to S3 and invalidate
  CloudFront" with "The web identity token provided could not be validated":
  shared-infra has no GitHub OIDC provider (`aws iam
  list-open-id-connect-providers` is empty), so `site-publish`'s trust names
  a provider that does not exist. `stacks/github-oidc` would create it, but it
  has never been applied there. Fixed 2026-12-06 06:12 UTC by applying
  `stacks/site` with `create_github_oidc_provider=true` (1 added, the
  provider; the role's trust already named its ARN). The command, while
  signed in to shared-infra (`AWS_PROFILE=shared`), from
  `platform/aws/stacks/site`:

  ```
  tofu init -backend-config=bucket=<shared-infra>-site-bootstrap-state -backend-config=key=site/terraform.tfstate -backend-config=region=us-east-2
  tofu apply -var deploy_role_arn= -var 'allowed_account_ids=["<shared-infra>"]' -var enable_custom_domains=true -var create_github_oidc_provider=true -var 'moved_dirs={"petal-and-wing"="for-leya"}'
  ```

  The first CI publish to AWS followed (`5059b96c`, live 2026-12-06 07:01
  UTC); the stack was then applied without the `moved_dirs` var (the default
  `{}`), and `/petal-and-wing/` now answers 200 with its own pages. Keep
  `create_github_oidc_provider=true` on every later apply (drop the
  `moved_dirs` var). If
  `stacks/github-oidc` is ever applied to shared-infra, import this provider
  into it first (`tofu state rm` here, `tofu import` there): an account holds
  one provider per URL.
- `stacks/site` and `stacks/dns` are not in CI's apply list and keep their
  state in the shared-infra bucket; moving them under `priv-aws-apply.yml`
  needs `stacks/github-oidc` applied (the site apply roles).
- SES: the `marisstella.app` identity in the apps account had failed
  verification (its DKIM records were never in Cloudflare). This run added
  them (three DKIM CNAMEs, and MX plus SPF for `bounce.marisstella.app`, by
  API, not yet in a stack). If SES does not pick them up on its own, re-start
  the identity's verification. Email keeps its current sender until SES
  production access.
- The paid apps' own moves (`apps.d`), and private-monorepo's CI runners
  (the owner's one console click on the CodeConnections connection).
