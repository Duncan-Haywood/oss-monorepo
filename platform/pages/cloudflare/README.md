# What is left of the site on Cloudflare

The public site moved to AWS CloudFront on 2026-12-05
(`platform/aws/stacks/site`, `docs/history/2026-12-05-site-cutover-to-aws.md`).
It was served here by two Workers from 2026-10-29 (the site Worker and a
shard, split for the free plan's 20,000-file limit). On 2026-12-06 the shard
was deleted and the site Worker, `monorepo-projects-site`, became a plain 301
from its workers.dev address to the same path on https://marisstella.app/
(`redirect.mjs`, `wrangler.toml`), because old links, issue templates and
posts still use that address. CI no longer deploys anything here; after a
change to `redirect.mjs`, run `wrangler deploy` in this directory.

DNS and the domain's registration stay on Cloudflare (the registrar is
Cloudflare, which requires Cloudflare DNS). Email Routing stays too:

## Email: support@, hello@ and accounts@marisstella.app

Mail to the domain is Cloudflare Email Routing (free), kept as code like the
rest of this directory: `email-routing.json` lists the addresses,
`email-routing.mjs` makes Cloudflare match it (dry run unless `APPLY=1`),
and `.github/workflows/priv-cloudflare-email.yml` runs it on demand. Every address
is delivered to the edge Worker's agent-managed inbox
(`platform/edge/inbox.mjs`), not forwarded to anyone (owner, 2026-11-03:
"agent managed inbox not mine", "no forwarding"). The mail stays in the
Worker's D1 database and is never committed, because the repository is public.
`accounts@` is the sign-up address for the portfolio's platform accounts
(Bluesky, Mastodon, dev.to, npm, ...); the list of those accounts and their
setup steps is `portfolio/distribution/SETUP.md`.

Owner setup, once: give the deploy token the Email Routing permissions the
script's header lists (or add a second token), run the workflow with
"apply" ticked, and set the Worker's `INBOX_TOKEN` secret
(`platform/edge/README.md`, "Inbox"). There is no verification link: a
Worker destination needs none. Until then `marisstella.app` has no MX record
and mail to it bounces (checked 2026-10-31). Sending (`noreply@`) is not part of this: a product
that sends mail uses its own provider key (`ventures/local-site-studio`,
`EMAIL_FROM`).
