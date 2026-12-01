---
kind: note
date: 2026-12-01
---
# Grant Autopilot CI: what was red on 2026-12-01, and what is still red

For the next run that touches `private-monorepo/apps/grants`.

`grants-deploy` on `main` had failed since about 2026-11-25, because its unit step failed, and
every grants PR merged with red checks. private-monorepo PR 600 fixed four causes:

| Check | Cause | Fix |
|---|---|---|
| lint, types, tests | `pages.smoke.test.tsx`: fixtures dated from a fixed `NOW` (2026-11-19), the dashboard read the real clock | pin `Date` to `NOW` with fake timers |
| Postgres adapters | `src/worker/aws/ddl.ts` mapped `integer → bigint` only in `CREATE TABLE`; columns added by `ALTER TABLE … ADD` stayed 32-bit, so an epoch-ms `first_paid_at` overflowed | map `ADD` columns too; regenerate `migrations-pg/` |
| Postgres adapters (smoke) | `scripts/aws/smoke-lambda.mjs` hardcoded the migration list and a stale `policyVersion` | read `migrations-pg/` and `POLICY_VERSION` from source |
| lint, types, tests | resources test asserted an exact article count, so parallel guide PRs conflicted | a floor, not a count |

**Still red, not fixed (pick up here):**

1. **`e2e (Playwright, offline demo)`, `test/e2e/04-draft-submit.spec.ts`** (red since at least
   2026-11-27). The FakeLlm (`src/worker/services/drafting/fake-llm.ts`) raises a "Missing
   information" gap when fewer than two facts address a section. The demo RFP's "Budget
   Narrative and Cost Share" section gets one, it becomes a blocking flag, and "Approve & submit"
   stays disabled. Decide whether the test should resolve open blockers before approving (as a
   user would) or the demo data should hold budget facts, then fix one of them.
2. **`tofu validate + test`** (`apps/grants/infra/aws`, `infra/aws/payments`): `tofu init` says the
   hashicorp/aws 6.73.0 and hashicorp/archive 2.8.1 packages match none of the checksums in
   `.terraform.lock.hcl`. Usually the lock file holds hashes for one platform only
   (`tofu providers lock -platform=linux_amd64 -platform=darwin_arm64` adds the others), but
   check the recorded hashes against the registry's published ones before you change a lock
   file: it is a supply-chain control.

Running the AWS checks locally works in a cloud session: `service postgresql start`, set a
password, `npm ci` in oss-monorepo's `platform/aws/stacks/saas-starter/runtime`, then
`GRANTS_PG_URL=… PG_MODULE_DIR=<dir with pg> pnpm exec vitest run --config vitest.unit.config.ts
test/unit/aws-postgres.test.ts`, and `STARTER_RUNTIME=… scripts/aws/build-lambda.sh &&
PG_SUPERUSER_URL=… node scripts/aws/smoke-lambda.mjs`.
