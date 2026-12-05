// Composition root: builds the per-request context. Services are plain functions `(ctx, ...)`.
import { createDb, type Db } from "./db/client";
import type { Env } from "./env";
import { createLogger, type Logger } from "./lib/logger";
import { createQboGateway, type QboGateway } from "./ports/accounting";
import { type BillingProvider, createBillingProvider } from "./ports/billing";
import { createEmailSender, type EmailSender, FakeEmailSender } from "./ports/email";
import { withFileStore } from "./ports/file-store";

export interface AppContext {
  env: Env;
  db: Db;
  billing: BillingProvider | null;
  email: EmailSender;
  /** QuickBooks Online, or null while the integration is dark (ports/accounting.ts). */
  qbo: QboGateway | null;
  logger: Logger;
  now: () => Date;
}

/** Refuse to run with APP_ENV=test outside the vitest runner (it enables a test-only identity header). */
export function assertRuntimeEnv(env: Pick<Env, "APP_ENV" | "TEST_SCHEMA_SQL">): void {
  if (env.APP_ENV === "test" && !env.TEST_SCHEMA_SQL) {
    throw new Error("APP_ENV=test outside the test runner: refusing to start");
  }
}

/** Per-isolate fake so mail survives across requests in tests and the offline demo. */
const fakeEmail = new FakeEmailSender();
export const testFakes = { email: fakeEmail };

/** Tests and the offline demo keep mail in memory; FAKE_EXTERNALS is refused in production. */
export function usesFakeEmail(env: Pick<Env, "APP_ENV" | "FAKE_EXTERNALS">): boolean {
  if (env.APP_ENV === "production") return false;
  return env.APP_ENV === "test" || env.FAKE_EXTERNALS === "true";
}

/**
 * The offline demo's clock (FAKE_EXTERNALS=true, never production): with FAKE_NOW set to an ISO
 * instant, the server's "today" starts there when the isolate first asks and runs at real speed from
 * then on, so a scripted run (the marketing stills, test/stills) gets the same dates on every
 * capture and the order of events still holds. Anything else, or an unparseable value, is the real
 * clock.
 */
export function demoClock(
  env: Pick<Env, "APP_ENV" | "FAKE_EXTERNALS" | "FAKE_NOW">,
): (() => Date) | null {
  if (env.APP_ENV === "production" || env.FAKE_EXTERNALS !== "true" || !env.FAKE_NOW) return null;
  const anchor = Date.parse(env.FAKE_NOW);
  if (!Number.isFinite(anchor)) return null;
  if (demoStart === null || demoStart.anchor !== anchor)
    demoStart = { anchor, realStart: Date.now() };
  const start = demoStart;
  return () => new Date(start.anchor + (Date.now() - start.realStart));
}
let demoStart: { anchor: number; realStart: number } | null = null;

export function createAppContext(rawEnv: Env, overrides: Partial<Omit<AppContext, "env">> = {}) {
  assertRuntimeEnv(rawEnv);
  // FILES is R2 when bound, else D1 (ports/file-store.ts), so attachments work before R2 is switched on.
  const env = withFileStore(rawEnv);
  const logger = overrides.logger ?? createLogger({ app: "payapps", env: env.APP_ENV });
  return {
    env,
    db: overrides.db ?? createDb(env.DB),
    billing: overrides.billing === undefined ? createBillingProvider(env) : overrides.billing,
    email: overrides.email ?? (usesFakeEmail(env) ? fakeEmail : createEmailSender(env, logger)),
    qbo: overrides.qbo === undefined ? createQboGateway(env) : overrides.qbo,
    logger,
    now: overrides.now ?? demoClock(env) ?? (() => new Date()),
  } satisfies AppContext;
}
