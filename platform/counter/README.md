# First-party visitor counter

A cookieless page-view counter for the GitHub Pages catalogue that we run
ourselves. It needs no analytics vendor, no third-party account and no
dependencies, in about 200 lines of Node.

**Why it exists.** GitHub Pages gives the owner no visitor numbers, so
`portfolio/usage/usage.yaml` has read `live_url_visitors: null` since the
site went up. The owner's 2026-10-16 direction (`prompts/goals.md`) asks for a
privacy-respecting count of visitors to the Pages site, with the aggregates
committed to the repository, and without a pile of user-managed accounts. A
static host cannot receive a request. So the only missing piece was ever one
small always-on process, and this is it.

## What it records

```json
{ "2026-10-16": { "hub": 41, "shop-rate-calculator": 3 } }
```

It keeps one integer per UTC day per page slug and nothing else, plus one
per day per distribution channel (`"ref:npm": 2`) when a visitor followed one
of the portfolio's own tagged links (`?ref=<tag>`, a closed list in `REFS`;
see `platform/distribution/attribution.mjs`). Those keys are arrivals already
counted under their page, so `pull.mjs` reports them separately rather than
adding them to the total. A load from another site also adds one to
`"src:<class>"` (`"src:google": 5`): the page reduces `document.referrer` to
one of the closed list `SOURCES` in `counter.mjs` (`google`, `bing`,
`chatgpt`, `reddit`, `hackernews`, ..., `other`) in the browser, so the
referring host is never sent. That answers "which kind of site sends people",
which distribution work needs. It identifies no one and stores nothing on the
device, so it needs no consent (`portfolio/usage/README.md`, rule 1). It
stores no IP address, user agent, referring URL or host, cookie, identifier,
or any time finer than the day. The page sends only its own `data-pf-slug`, and the server rejects
anything that does not match `SLUG_RE`. Self-declared crawlers and the hub's
"Don't count my visit" opt-out are not counted. Browsers sending `DNT: 1` or
`Sec-GPC: 1` are counted from 2026-11-24, like any other anonymous page load:
DNT has no legal force and GPC opts out of selling or sharing data, which this
tally is neither (`docs/legal/privacy-baseline.md`). Before that date they
were dropped, so earlier days read lower. Each slug is
capped per day, so scripted inflation shows up as an obviously absurd
number.

**Funnel events** (2026-11-24): pages that mark a product CTA, an
industry page, `/products/` or an outbound product link with `data-funnel`
also send one beacon per such event, tallied per day under
`fn:<event>:<industry>:<product>:<page>` and never added to page totals.
Markup, rules and the report: [`FUNNEL.md`](FUNNEL.md).

**Unit: page loads by browsers that did not opt out. These are not people.**
Never write them up as visitors or users without that qualifier.

## Parts

| File | What it does |
|---|---|
| `counter.mjs` | The server. `POST /hit` `{"p":"<slug>"}` adds one count. `GET /counts?since=YYYY-MM-DD` returns the aggregates. `GET /healthz` is a health check. |
| `pull.mjs` | Copies `/counts` into `portfolio/usage/site-visits.json`. It merges by keeping the larger count per day and slug, so restoring an older backup never shrinks the record. |
| `bet-traffic.mjs` | Page views per paid bet over the last N days: loads on the free tools `portfolio/monetization/verticals.json` marks as each bet's front door (beacon), views of its marketing pages and its app subdomain (Web Analytics), and the whole site's search referrals by half-window. `node platform/counter/bet-traffic.mjs [--days 14] [--json]`. |
| `funnel-report.mjs` | Summarises the `fn:` funnel events in `site-visits.json` per industry, page and product ([`FUNNEL.md`](FUNNEL.md)). |
| `site.json` | The counter's public origin. **Empty means off**: the built site then carries no beacon, and its privacy copy says the tally never leaves the browser. |
| `../pages/build.mjs` | When `site.json` (or `--counter-url=`/`PAGES_COUNTER_URL`) names an origin, the shared `pf-site.js` adds one `sendBeacon` after every opt-out check. The About page, the hub's privacy note and `llms.txt` then describe the ping. The beacon and the copy switch on together, so they cannot disagree. |

## Turning it on (once)

It needs one machine with a public HTTPS address. Any of these work, and none
needs a new account:

- a VPS you already rent;
- a home server or always-on machine behind your router, with Caddy for
  TLS.

With Docker, one command does the server and TLS (`deploy/`; DNS for the host must point at the machine first):

```sh
cd platform/counter/deploy
COUNTER_HOST=count.example.org COUNTER_ORIGIN=https://duncan-haywood.github.io docker compose up -d
```

The Compose file builds Caddy from `deploy/caddy/` (`Dockerfile.caddy`)
instead of pulling `caddy:2-alpine`: every Caddy release up to 2.11.9 ships
`golang.org/x/net` v0.60.0 (CVE-2026-78661, code-scanning alert #1665), so
`caddy/go.mod` pins Caddy 2.11.9 with x/net replaced by v0.62.0 and a few other
patched dependencies. The image runs Caddy as an unprivileged `caddy` user that
can still bind 80/443. Once a Caddy release requires x/net v0.62.0 or later,
drop the `replace` line (or go back to the official image pinned by digest).

Without Docker, on that machine:

```sh
git clone https://github.com/Duncan-Haywood/oss-monorepo && cd oss-monorepo/platform/counter
COUNTER_ORIGIN=https://duncan-haywood.github.io COUNTER_STORE=/var/lib/counter/counts.json PORT=8787 node counter.mjs
```

Run it under systemd (`Restart=always`) and put Caddy in front of it:

```
count.example.org {
  reverse_proxy 127.0.0.1:8787
  log { output discard }   # Caddy's access log would hold IPs; the counter never sees them stored
}
```

Then commit `"url": "https://count.example.org"` to `site.json` and publish
the site (`platform/pages/publish-branch.sh`). From then on, any session can
run:

```sh
COUNTER_URL=https://count.example.org node platform/counter/pull.mjs
```

and commit `portfolio/usage/site-visits.json` with its other work.

**Live path (2026-10-24):** the deployed counter is the Cloudflare Worker in
[`platform/edge/`](../edge/README.md), which runs `core.mjs`'s rules against D1
and adds country, device and crawler breakdowns. The `site-usage-pull` workflow
copies its counts daily into `site-visits.json` on the `usage-data` branch
(the owner asked for a daily copy on 2026-10-20; main's ruleset has refused the
workflow's direct push since 2026-10-31). `node platform/counter/usage-data.mjs
sync` copies the branch into `portfolio/usage/` for a PR
([`portfolio/usage/README.md`](../../portfolio/usage/README.md), "Where the daily
pull lands"). The Node server here is the self-hosted
alternative and is not deployed.

## Tests

```sh
node --test platform/counter/*.test.mjs platform/pages/counter-wiring.test.mjs
```
