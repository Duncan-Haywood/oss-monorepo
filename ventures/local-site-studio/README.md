# Local Site Studio

Pre-built websites for local businesses — preview before you buy. Starter $500 one-time; Growth and Complete add a monthly or annual plan (prices in `src/lib/pricing/bundles.ts`). Not deployed and checkout not live (no Stripe prices configured).

Operated by **Maris Stella Labs** (Colorado, USA). Documentation lives in the app at `/docs` — not markdown files.

## Hosting on AWS: not moved yet, on purpose (2026-11-25)

The portfolio is moving to AWS (task `aws-move-products`). This app's Convex backend was never deployed (no
`CONVEX_DEPLOYMENT`, no deploy workflow), so there is nothing running to move. When this product is chosen to launch, it
is built on the AWS starter directly (a Postgres driver for `src/lib/db.ts` beside the SQLite one) instead of deploying
Convex first. Reasons and scope: `docs/reports/2026-11-25-aws-move-products.md`, "Exception".

## Quick start

```bash
npm install
cp .env.example .env.local
# Set NEXT_PUBLIC_BRAND_NAME in .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) · Docs at [http://localhost:3000/docs](http://localhost:3000/docs)

## Two-layer branding

| Layer | Env var | Used for |
|-------|---------|----------|
| Public brand | `NEXT_PUBLIC_BRAND_NAME` | Marketing, outreach, voice agent |
| Legal entity | `NEXT_PUBLIC_LEGAL_ENTITY` | Stripe, contracts, compliance |

See `/docs/legal` in the running app.

## Routes

| Route | Purpose |
|-------|---------|
| `/` | Landing page |
| `/docs` | Documentation index (TSX pages) |
| `/docs/legal`, `/docs/compliance`, etc. | Operator docs |
| `/preview/[slug]` | Client preview template |
| `/checkout` | Stripe checkout (answers 501 until Stripe keys and Price IDs are set) |
| `/dashboard` | Operator console: lead pipeline, outreach, billing (needs `OPERATOR_DASHBOARD_PASSWORD` in a production build) |

## Tech stack

Next.js 16 · TypeScript · Tailwind v4 · Vercel · Stripe

## Known gaps

From the quality audit of [2026-12-01](../../portfolio/quality/audits/2026-12-01-local-site-studio.json) and its re-audit the same day ([2026-12-01-local-site-studio-reaudit](../../portfolio/quality/audits/2026-12-01-local-site-studio-reaudit.json)). Still open: unsubscribe tokens are signed with the Resend API key, so rotating that key breaks unsubscribe links already sent (needs a dedicated signing secret and a grace period for old tokens); several modules are far past reviewable size (`leads-client.tsx`, `dashboard/leads/actions.ts`, `lib/db.ts`, the Stripe webhook route) and a 7 MB agent process log is compiled into the app. Fixed in PR #20971: the EAA buyer check follows Recommendation 2003/361/EC Art. 2(3); the pricing card no longer lists a live phone agent. Fixed in the re-audit's PR: a production build with no `OPERATOR_DASHBOARD_PASSWORD` answers 503 instead of an open dashboard; marketing email refuses to send without a real `NEXT_PUBLIC_COMPANY_ADDRESS` (CAN-SPAM); the home page says checkout is not live while Stripe prices are unset; the category pages and upsell emails stop promising live call answering and booking; Stripe's `paused` status pauses recurring service; `llms.txt` lists every price.

## License

All rights reserved — see [`LICENSE`](LICENSE).
