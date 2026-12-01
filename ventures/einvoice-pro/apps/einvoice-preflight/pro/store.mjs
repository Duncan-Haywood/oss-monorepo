// @ts-check
// Accounts, API keys, clients, run history and usage. Proprietary (see ../LICENSE, part 2).
//
// Tenant rule: every method that touches tenant data takes `accountId` first and filters by it;
// a lookup by id that belongs to another account returns null, exactly as if it did not exist.
// Invoice contents are never stored: a run keeps file names, SHA-256 hashes, rule ids and fix
// ids, enough for an accountant's per-client history and audit trail.
//
// Billing rows (subscription, pending checkouts, webhook events) follow the same rule, apart from
// the three lookups a verified webhook makes by provider id or checkout id (marked below).
//
// MemoryStore is the reference implementation; FileStore persists the same data as one JSON
// file (atomic rename) for a single-process deployment. A D1/SQLite adapter implements the same
// methods.
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * @typedef {{ id: string, name: string, plan: string, createdAt: string, termsVersion: string | null,
 *   email: string | null, emailVerifiedAt: string | null, digest: DigestFrequency, digestLang: string | null }} Account
 *   `email` is the verified sign-in address (lower-cased), set only through a verification link.
 *   `digest`: the client summary emailed to that address ("off" unless the account turned it on;
 *   pro/digest.mjs), in `digestLang` (null: English).
 * @typedef {"off" | "weekly" | "monthly"} DigestFrequency
 * @typedef {{ accountId: string, period: string, createdAt: string }} DigestSend
 *   One per account and digest period ("2026-W48", "2026-11"): claimed before the send, so a second
 *   admin call for the same period sends nothing twice.
 * @typedef {{ id: string, accountId: string, kind: "verify" | "signin", email: string, hash: string,
 *   createdAt: string, expiresAt: string, consumedAt: string | null }} EmailToken
 *   One-time link token: only its SHA-256 is stored. "verify" proves an inbox for `email`;
 *   "signin" signs in to the account whose verified address it was sent to.
 * @typedef {{ id: string, accountId: string, name: string, prefix: string, hash: string, createdAt: string, lastUsedAt: string | null, revokedAt: string | null }} ApiKey
 * `size`: the client's size class for its e-invoicing start date (pro/mandate.mjs), "" when not set.
 * @typedef {{ id: string, accountId: string, name: string, country: string, vatId: string, reference: string, size: string, createdAt: string }} Client
 * @typedef {{ file: string, sha256: string, bytes: number, status: string, rules: string[], blocking: number,
 *   fixesApplied: string[], fixedSha256: string | null, fixedStatus: string | null }} RunFile
 * @typedef {{ id: string, accountId: string, clientId: string, createdAt: string, lang: string, profile: string,
 *   totals: { files: number, passed: number, failed: number, fixable: number }, files: RunFile[],
 *   jobs?: import("./progress.mjs").RunJob[] }} Run
 * A client's upload link (server.mjs, "Client upload links"): the SHA-256 of the link's secret, one per client.
 * @typedef {{ accountId: string, clientId: string, hash: string, createdAt: string, expiresAt: string, lastUsedAt: string | null }} UploadLink
 * What the firm sees of its link: never the hash.
 * @typedef {{ clientId: string, createdAt: string, expiresAt: string, lastUsedAt: string | null }} UploadLinkInfo
 * @typedef {{ accountId: string, period: string, documents: number, llmExplanations: number, errorDocuments: number }} Usage
 *   `errorDocuments`: of `documents`, the invoices a check found errors in that month (the metered
 *   API plan's "explained" unit, plans.mjs meterStatement). Counted for every plan, capped by none.
 * @typedef {{ accountId: string, period: string, sha256: string, explained: boolean, hadErrors?: boolean }} MeteredDocument
 * @typedef {{ accountId: string, period: string, planKey: string, amountMinor: number, currency: string,
 *   status: "pending" | "charged" | "failed" | "none" | "skipped", reason: string | null,
 *   providerSubscriptionId: string | null, providerChargeId: string | null, createdAt: string,
 *   finishedAt: string | null }} UsageCharge
 *   One per account and closed month for the metered plan (billing.mjs, settleUsage). "pending" is
 *   claimed and never retried automatically: a crash between the claim and the provider's answer
 *   leaves it for a person to check, so a month is never charged twice.
 * @typedef {{ ok: boolean, used: number, added: string[] }} MeterResult
 * @typedef {{ accountId: string, planKey: string, status: import("../../../packages/billing/src/index.ts").SubscriptionStatus,
 *   providerCustomerId: string | null, providerSubscriptionId: string | null, currentPeriodStart: string | null,
 *   currentPeriodEnd: string | null, cancelAtPeriodEnd: boolean, providerUpdatedAt: string | null,
 *   pastDueSince: string | null, updatedAt: string } & Partial<SubscriptionRecord>} Subscription
 * @typedef {{ priceAmountMinor: number | null, priceCurrency: string | null, billingInterval: string | null,
 *   billingFrequency: number | null, priceQuantity: number | null, priceDiscounted: boolean | null,
 *   trialStartedAt: string | null, firstPaidAt: string | null, canceledAt: string | null }} SubscriptionRecord
 *   The billed price exactly as the last applied webhook reported it (the only MRR source) and the
 *   lifecycle stamps (packages/billing nextLifecycleStamps). All null until a webhook sets them.
 * @typedef {{ id: string, actorType: "service", actorId: string, action: string,
 *   metadata: Record<string, unknown> | null, createdAt: string }} AdminAuditEntry
 *   Platform audit row for every /v1/admin read: no account id, never invoice contents.
 * @typedef {{ id: string, accountId: string, planKey: string, interval: "month" | "year", createdAt: string,
 *   expiresAt: string, consumedAt: string | null, providerSubscriptionId: string | null }} PendingCheckout
 * @typedef {{ provider: string, providerEventId: string, type: string, outcome: string, reason: string | null,
 *   accountId: string | null, receivedAt: string }} WebhookEvent
 * @typedef {{ accounts: Account[], apiKeys: ApiKey[], clients: Client[], runs: Run[], usage: Usage[],
 *   subscriptions: Subscription[], pendingCheckouts: PendingCheckout[], webhookEvents: WebhookEvent[],
 *   meteredDocuments: MeteredDocument[], adminAudit: AdminAuditEntry[], emailTokens: EmailToken[],
 *   usageCharges: UsageCharge[], digestSends: DigestSend[], uploadLinks: UploadLink[] }} Data
 */

/** @param {UploadLink} l @returns {UploadLinkInfo} */
export const uploadLinkInfo = (l) => ({ clientId: l.clientId, createdAt: l.createdAt, expiresAt: l.expiresAt, lastUsedAt: l.lastUsedAt ?? null });

/** @param {string} prefix */
export const newId = (prefix) => `${prefix}_${randomBytes(10).toString("base64url")}`;

/** @returns {Data} */
const emptyData = () => ({
  accounts: [],
  apiKeys: [],
  clients: [],
  runs: [],
  usage: [],
  subscriptions: [],
  pendingCheckouts: [],
  webhookEvents: [],
  meteredDocuments: [],
  adminAudit: [],
  emailTokens: [],
  usageCharges: [],
  digestSends: [],
  uploadLinks: [],
});

/** The recorded-price and lifecycle fields, null when absent. @returns {SubscriptionRecord} */
export const subscriptionRecord = (/** @type {Partial<SubscriptionRecord>} */ s) => ({
  priceAmountMinor: s.priceAmountMinor ?? null,
  priceCurrency: s.priceCurrency ?? null,
  billingInterval: s.billingInterval ?? null,
  billingFrequency: s.billingFrequency ?? null,
  priceQuantity: s.priceQuantity ?? null,
  priceDiscounted: s.priceDiscounted ?? null,
  trialStartedAt: s.trialStartedAt ?? null,
  firstPaidAt: s.firstPaidAt ?? null,
  canceledAt: s.canceledAt ?? null,
});

export class MemoryStore {
  /** @param {{ now?: () => Date, data?: Data }} [opts] */
  constructor(opts = {}) {
    this.now = opts.now ?? (() => new Date());
    /** @type {Data} */
    this.data = opts.data ?? emptyData();
  }

  /** Called after every mutation; FileStore persists here. */
  persist() {}

  // --- accounts ---
  /** @param {{ name: string, plan?: string, termsVersion?: string | null }} input @returns {Promise<Account>} */
  async createAccount(input) {
    const account = {
      id: newId("acct"),
      name: input.name,
      plan: input.plan ?? "trial",
      createdAt: this.now().toISOString(),
      termsVersion: input.termsVersion ?? null,
      email: null,
      emailVerifiedAt: null,
      digest: /** @type {DigestFrequency} */ ("off"),
      digestLang: null,
    };
    this.data.accounts.push(account);
    this.persist();
    return account;
  }

  /** @param {string} id */
  async getAccount(id) {
    const a = this.data.accounts.find((x) => x.id === id);
    return a ? { ...a, email: a.email ?? null, emailVerifiedAt: a.emailVerifiedAt ?? null, digest: a.digest ?? "off", digestLang: a.digestLang ?? null } : null;
  }

  // --- client summary email (pro/digest.mjs) ---
  /** @param {string} accountId @param {DigestFrequency} digest @param {string | null} lang @returns {Promise<"ok" | "not_found">} */
  async setAccountDigest(accountId, digest, lang) {
    const a = this.data.accounts.find((x) => x.id === accountId);
    if (!a) return "not_found";
    a.digest = digest;
    a.digestLang = lang;
    this.persist();
    return "ok";
  }

  /**
   * Cross-tenant, for the admin-triggered send only: the accounts that asked for this digest and
   * still have a verified address, oldest first.
   * @param {"weekly" | "monthly"} frequency @returns {Promise<Account[]>}
   */
  async listDigestAccounts(frequency) {
    const ids = this.data.accounts.filter((a) => (a.digest ?? "off") === frequency && a.email).map((a) => a.id);
    return /** @type {Account[]} */ ((await Promise.all(ids.map((id) => this.getAccount(id)))).filter(Boolean));
  }

  /** True the first time for an account and period, false after. @param {string} accountId @param {string} period */
  async claimDigest(accountId, period) {
    this.data.digestSends ??= [];
    if (this.data.digestSends.some((d) => d.accountId === accountId && d.period === period)) return false;
    this.data.digestSends.push({ accountId, period, createdAt: this.now().toISOString() });
    this.persist();
    return true;
  }

  /** Undo a claim whose send failed, so the next call retries it. @param {string} accountId @param {string} period */
  async releaseDigest(accountId, period) {
    this.data.digestSends = (this.data.digestSends ?? []).filter((d) => !(d.accountId === accountId && d.period === period));
    this.persist();
  }

  // --- sign-in email ---
  /**
   * Sign-in lookup by verified address: the address is what the person proves, so like the key
   * hash this is a cross-tenant read. It only ever leads to sending a link to that address.
   * @param {string} email
   */
  async findAccountByEmail(email) {
    const a = this.data.accounts.find((x) => x.email === email);
    return a ? this.getAccount(a.id) : null;
  }

  /**
   * Set (or with null, remove) the account's verified sign-in address. Returns "taken" when
   * another account already has it, and leaves both accounts unchanged.
   * @param {string} accountId @param {string | null} email @returns {Promise<"ok" | "taken" | "not_found">}
   */
  async setAccountEmail(accountId, email) {
    const a = this.data.accounts.find((x) => x.id === accountId);
    if (!a) return "not_found";
    if (email && this.data.accounts.some((x) => x.id !== accountId && x.email === email)) return "taken";
    a.email = email;
    a.emailVerifiedAt = email ? this.now().toISOString() : null;
    this.persist();
    return "ok";
  }

  /** @param {string} accountId @param {{ kind: "verify" | "signin", email: string, hash: string, expiresAt: string }} input @returns {Promise<EmailToken>} */
  async createEmailToken(accountId, input) {
    const t = this.now().toISOString();
    const dayAgo = new Date(this.now().getTime() - 86_400_000).toISOString();
    // keep a day of tokens (the send caps count them, used or not), drop the rest
    this.data.emailTokens = this.data.emailTokens.filter((x) => x.createdAt > dayAgo || (x.expiresAt > t && !x.consumedAt));
    const token = { id: newId("etok"), accountId, ...input, createdAt: t, consumedAt: null };
    this.data.emailTokens.push(token);
    this.persist();
    return token;
  }

  /**
   * Use a link token once: returns it if it exists for this kind, is unexpired and unused, and
   * marks it used; otherwise null. Lookup by hash (the hash is the credential).
   * @param {"verify" | "signin"} kind @param {string} hash
   */
  async consumeEmailToken(kind, hash) {
    const t = this.now().toISOString();
    const token = this.data.emailTokens.find((x) => x.hash === hash && x.kind === kind && !x.consumedAt && x.expiresAt > t);
    if (!token) return null;
    token.consumedAt = t;
    this.persist();
    return { ...token };
  }

  /** Links sent to an address since a time (any kind): the per-address send cap. @param {string} email @param {string} sinceIso */
  async countEmailTokensSince(email, sinceIso) {
    return this.data.emailTokens.filter((x) => x.email === email && x.createdAt >= sinceIso).length;
  }

  // --- API keys ---
  /** @param {string} accountId @param {{ name: string, prefix: string, hash: string }} input @returns {Promise<ApiKey>} */
  async createApiKey(accountId, input) {
    const key = { id: newId("key"), accountId, ...input, createdAt: this.now().toISOString(), lastUsedAt: null, revokedAt: null };
    this.data.apiKeys.push(key);
    this.persist();
    return key;
  }

  /** Authentication lookup: the hash is the credential, so this is the one cross-tenant read. @param {string} hash */
  async findActiveApiKeyByHash(hash) {
    const key = this.data.apiKeys.find((k) => k.hash === hash && !k.revokedAt) ?? null;
    if (key) {
      key.lastUsedAt = this.now().toISOString();
      this.persist();
    }
    return key;
  }

  /** @param {string} accountId */
  async listApiKeys(accountId) {
    return this.data.apiKeys.filter((k) => k.accountId === accountId && !k.revokedAt);
  }

  /** @param {string} accountId @param {string} id */
  async revokeApiKey(accountId, id) {
    const key = this.data.apiKeys.find((k) => k.accountId === accountId && k.id === id && !k.revokedAt);
    if (!key) return false;
    key.revokedAt = this.now().toISOString();
    this.persist();
    return true;
  }

  // --- clients (the accountant's customers) ---
  /** @param {string} accountId @param {{ name: string, country?: string, vatId?: string, reference?: string, size?: string }} input @returns {Promise<Client>} */
  async createClient(accountId, input) {
    const client = {
      id: newId("cli"),
      accountId,
      name: input.name,
      country: input.country ?? "",
      vatId: input.vatId ?? "",
      reference: input.reference ?? "",
      size: input.size ?? "",
      createdAt: this.now().toISOString(),
    };
    this.data.clients.push(client);
    this.persist();
    return client;
  }

  /**
   * Changes the given fields of one client; null when it is not this account's.
   * @param {string} accountId @param {string} id
   * @param {{ name?: string, country?: string, vatId?: string, reference?: string, size?: string }} patch
   * @returns {Promise<Client | null>}
   */
  async updateClient(accountId, id, patch) {
    const client = this.data.clients.find((c) => c.accountId === accountId && c.id === id);
    if (!client) return null;
    for (const k of /** @type {const} */ (["name", "country", "vatId", "reference", "size"])) if (patch[k] !== undefined) client[k] = patch[k];
    this.persist();
    return { ...client, size: client.size ?? "" };
  }

  /** @param {string} accountId */
  async listClients(accountId) {
    // clients saved before the size field (2026-12-01) read as ""
    return this.data.clients.filter((c) => c.accountId === accountId).map((c) => ({ ...c, size: c.size ?? "" }));
  }

  /** @param {string} accountId */
  async countClients(accountId) {
    return this.data.clients.filter((c) => c.accountId === accountId).length;
  }

  /** @param {string} accountId @param {string} id */
  async getClient(accountId, id) {
    const c = this.data.clients.find((c) => c.accountId === accountId && c.id === id);
    return c ? { ...c, size: c.size ?? "" } : null;
  }

  /** Deletes the client and its history. @param {string} accountId @param {string} id */
  async deleteClient(accountId, id) {
    const before = this.data.clients.length;
    this.data.clients = this.data.clients.filter((c) => !(c.accountId === accountId && c.id === id));
    if (this.data.clients.length === before) return false;
    this.data.runs = this.data.runs.filter((r) => !(r.accountId === accountId && r.clientId === id));
    this.data.uploadLinks = (this.data.uploadLinks ?? []).filter((l) => !(l.accountId === accountId && l.clientId === id));
    this.persist();
    return true;
  }

  // --- client upload links (one per client; the hash of the link's secret is the credential) ---
  /**
   * Creates the client's upload link, replacing any earlier one (whose link stops working); null
   * when the client is not this account's.
   * @param {string} accountId @param {string} clientId @param {{ hash: string, expiresAt: string }} input
   * @returns {Promise<UploadLinkInfo | null>}
   */
  async setUploadLink(accountId, clientId, input) {
    if (!this.data.clients.some((c) => c.accountId === accountId && c.id === clientId)) return null;
    this.data.uploadLinks = (this.data.uploadLinks ?? []).filter((l) => !(l.accountId === accountId && l.clientId === clientId));
    const link = { accountId, clientId, hash: input.hash, createdAt: this.now().toISOString(), expiresAt: input.expiresAt, lastUsedAt: null };
    this.data.uploadLinks.push(link);
    this.persist();
    return uploadLinkInfo(link);
  }

  /** The client's link, expired or not, without its hash. @param {string} accountId @param {string} clientId @returns {Promise<UploadLinkInfo | null>} */
  async getUploadLink(accountId, clientId) {
    const link = (this.data.uploadLinks ?? []).find((l) => l.accountId === accountId && l.clientId === clientId);
    return link ? uploadLinkInfo(link) : null;
  }

  /** @param {string} accountId @param {string} clientId */
  async deleteUploadLink(accountId, clientId) {
    const before = (this.data.uploadLinks ?? []).length;
    this.data.uploadLinks = (this.data.uploadLinks ?? []).filter((l) => !(l.accountId === accountId && l.clientId === clientId));
    if (this.data.uploadLinks.length === before) return false;
    this.persist();
    return true;
  }

  /**
   * The upload page's lookup: the hash is the credential, so like the API-key lookup this reads
   * across accounts. An expired link is null. Records the use.
   * @param {string} hash @returns {Promise<{ accountId: string, clientId: string, expiresAt: string } | null>}
   */
  async findUploadLinkByHash(hash) {
    const t = this.now().toISOString();
    const link = (this.data.uploadLinks ?? []).find((l) => l.hash === hash && l.expiresAt > t);
    if (!link) return null;
    link.lastUsedAt = t;
    this.persist();
    return { accountId: link.accountId, clientId: link.clientId, expiresAt: link.expiresAt };
  }

  // --- runs (batch uploads) ---
  /** @param {string} accountId @param {Omit<Run, "id" | "accountId" | "createdAt">} input @returns {Promise<Run>} */
  async addRun(accountId, input) {
    const run = { id: newId("run"), accountId, createdAt: this.now().toISOString(), ...input };
    this.data.runs.push(run);
    this.persist();
    return run;
  }

  /** Newest first. @param {string} accountId @param {string} clientId @param {{ limit?: number, before?: string }} [opts] */
  async listRuns(accountId, clientId, opts = {}) {
    const limit = Math.min(Math.max(opts.limit ?? 20, 1), 100);
    const all = this.data.runs
      .filter((r) => r.accountId === accountId && r.clientId === clientId && (!opts.before || r.createdAt < opts.before))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
    const items = all.slice(0, limit);
    return { items, nextCursor: all.length > limit ? items[items.length - 1].createdAt : null };
  }

  /** @param {string} accountId @param {string} clientId @param {string} id */
  async getRun(accountId, clientId, id) {
    return this.data.runs.find((r) => r.accountId === accountId && r.clientId === clientId && r.id === id) ?? null;
  }

  // --- billing (one subscription per account; see billing.mjs) ---
  /** @param {string} accountId @returns {Promise<Subscription | null>} */
  async getSubscription(accountId) {
    const row = this.data.subscriptions.find((s) => s.accountId === accountId);
    return row ? { ...row } : null;
  }

  /**
   * Webhook binding: the provider's subscription id names the row, so this is a cross-tenant read
   * (like findActiveApiKeyByHash). Only billing.mjs calls it, after the signature is verified.
   * @param {string} providerSubscriptionId
   */
  async findSubscriptionByProviderId(providerSubscriptionId) {
    const row = this.data.subscriptions.find((s) => s.providerSubscriptionId === providerSubscriptionId);
    return row ? { ...row } : null;
  }

  /** @param {string} accountId @param {Omit<Subscription, "accountId" | "updatedAt">} input @returns {Promise<Subscription>} */
  async upsertSubscription(accountId, input) {
    const row = { ...input, ...subscriptionRecord(input), accountId, updatedAt: this.now().toISOString() };
    const i = this.data.subscriptions.findIndex((s) => s.accountId === accountId);
    if (i >= 0) this.data.subscriptions[i] = row;
    else this.data.subscriptions.push(row);
    this.persist();
    return { ...row };
  }

  /**
   * Usage settlement: every subscription on `planKey`, across accounts (billing.mjs settleUsage,
   * called from the admin-token route and worker/settle-clock.mjs). Returns billing rows, never runs
   * or invoice data.
   * @param {string} planKey
   */
  async listSubscriptionsByPlan(planKey) {
    return this.data.subscriptions.filter((s) => s.planKey === planKey).map((s) => ({ ...s }));
  }

  /**
   * Claim the usage charge for an account and month: true the first time, false if any row exists.
   * @param {string} accountId @param {string} period
   * @param {{ planKey: string, amountMinor: number, currency: string, status: UsageCharge["status"], reason?: string | null, providerSubscriptionId?: string | null }} input
   */
  async claimUsageCharge(accountId, period, input) {
    if (this.data.usageCharges.some((c) => c.accountId === accountId && c.period === period)) return false;
    this.data.usageCharges.push({
      accountId,
      period,
      planKey: input.planKey,
      amountMinor: input.amountMinor,
      currency: input.currency,
      status: input.status,
      reason: input.reason ?? null,
      providerSubscriptionId: input.providerSubscriptionId ?? null,
      providerChargeId: null,
      createdAt: this.now().toISOString(),
      finishedAt: input.status === "pending" ? null : this.now().toISOString(),
    });
    this.persist();
    return true;
  }

  /** @param {string} accountId @param {string} period @param {{ status: UsageCharge["status"], reason?: string | null, providerChargeId?: string | null }} result */
  async finishUsageCharge(accountId, period, result) {
    const row = this.data.usageCharges.find((c) => c.accountId === accountId && c.period === period);
    if (!row) return;
    Object.assign(row, { status: result.status, reason: result.reason ?? null, providerChargeId: result.providerChargeId ?? null, finishedAt: this.now().toISOString() });
    this.persist();
  }

  /** @param {string} accountId @param {string} period @returns {Promise<UsageCharge | null>} */
  async getUsageCharge(accountId, period) {
    const row = this.data.usageCharges.find((c) => c.accountId === accountId && c.period === period);
    return row ? { ...row } : null;
  }

  /** @param {string} accountId @param {{ id: string, planKey: string, interval: "month" | "year", expiresAt: string }} input */
  async createPendingCheckout(accountId, input) {
    /** @type {PendingCheckout} */
    const row = { ...input, accountId, createdAt: this.now().toISOString(), consumedAt: null, providerSubscriptionId: null };
    this.data.pendingCheckouts.push(row);
    // Expired, never-used checkouts are kept a week for support questions, then dropped.
    const cutoff = new Date(this.now().getTime() - 7 * 86_400_000).toISOString();
    this.data.pendingCheckouts = this.data.pendingCheckouts.filter((c) => c.consumedAt || c.expiresAt > cutoff);
    this.persist();
    return { ...row };
  }

  /** The signed checkout token names the row: a cross-tenant read for the webhook only. @param {string} id */
  async getPendingCheckout(id) {
    const row = this.data.pendingCheckouts.find((c) => c.id === id);
    return row ? { ...row } : null;
  }

  /**
   * One-time use: marks the checkout consumed by this subscription. True when it was unconsumed or
   * already consumed by the same subscription (a retried delivery); false is a replay.
   * @param {string} id @param {string} providerSubscriptionId
   */
  async consumePendingCheckout(id, providerSubscriptionId) {
    const row = this.data.pendingCheckouts.find((c) => c.id === id);
    if (!row) return false;
    if (row.consumedAt) return row.providerSubscriptionId === providerSubscriptionId;
    row.consumedAt = this.now().toISOString();
    row.providerSubscriptionId = providerSubscriptionId;
    this.persist();
    return true;
  }

  /** Idempotency: true the first time an event id is seen, false for a redelivery. @param {string} provider @param {string} providerEventId @param {string} type */
  async claimWebhookEvent(provider, providerEventId, type) {
    if (this.data.webhookEvents.some((e) => e.provider === provider && e.providerEventId === providerEventId)) return false;
    this.data.webhookEvents.push({ provider, providerEventId, type, outcome: "processing", reason: null, accountId: null, receivedAt: this.now().toISOString() });
    this.persist();
    return true;
  }

  /** @param {string} provider @param {string} providerEventId @param {{ outcome: string, reason: string | null, accountId: string | null }} result */
  async finishWebhookEvent(provider, providerEventId, result) {
    const row = this.data.webhookEvents.find((e) => e.provider === provider && e.providerEventId === providerEventId);
    if (!row) return;
    Object.assign(row, result);
    this.persist();
  }

  /** Processing failed: forget the claim so the provider's retry is processed. @param {string} provider @param {string} providerEventId */
  async releaseWebhookEvent(provider, providerEventId) {
    this.data.webhookEvents = this.data.webhookEvents.filter((e) => !(e.provider === provider && e.providerEventId === providerEventId));
    this.persist();
  }

  // --- platform admin (owner console) -------------------------------------------------------
  // The ONLY cross-account reads besides authentication and webhook binding. Called only from the
  // /v1/admin/* routes in server.mjs, after the ADMIN_SERVICE_TOKEN check; never from tenant routes.
  // They return account metadata (name, plan, dates, subscription), never runs or invoice data.

  /**
   * Inputs for the admin metrics: every account's creation time, the accounts whose API key was
   * used since `sinceIso`, every subscription row and the webhook event types received.
   * @param {string} sinceIso
   */
  async adminSnapshot(sinceIso) {
    const active = new Set(this.data.apiKeys.filter((k) => k.lastUsedAt && k.lastUsedAt >= sinceIso).map((k) => k.accountId));
    return {
      accountCreatedAt: this.data.accounts.map((a) => a.createdAt),
      activeAccounts: active.size,
      subscriptions: this.data.subscriptions.map((s) => ({ ...s, ...subscriptionRecord(s) })),
      webhookEvents: this.data.webhookEvents.map((e) => ({ type: e.type, receivedAt: e.receivedAt })),
    };
  }

  /**
   * Accounts with their subscription, newest first (recent), trialing or trial-stamped since
   * `trialSinceIso` (trials), or canceled / past_due / cancel scheduled (churn).
   * @param {"recent" | "trials" | "churn"} list @param {number} limit @param {string} trialSinceIso
   * @returns {Promise<{ account: Account, subscription: Subscription | null }[]>}
   */
  async adminListAccounts(list, limit, trialSinceIso) {
    const subOf = new Map(this.data.subscriptions.map((s) => [s.accountId, { ...s, ...subscriptionRecord(s) }]));
    const rows = this.data.accounts.map((account) => ({ account: { ...account }, subscription: subOf.get(account.id) ?? null }));
    const desc = (/** @type {string | null | undefined} */ a, /** @type {string | null | undefined} */ b) => ((a ?? "") < (b ?? "") ? 1 : (a ?? "") > (b ?? "") ? -1 : 0);
    let out;
    if (list === "trials") {
      out = rows
        .filter((r) => r.subscription && (r.subscription.status === "trialing" || (r.subscription.trialStartedAt ?? "") >= trialSinceIso))
        .sort((a, b) => desc(a.subscription?.trialStartedAt, b.subscription?.trialStartedAt) || desc(a.account.createdAt, b.account.createdAt));
    } else if (list === "churn") {
      out = rows
        .filter((r) => r.subscription && (r.subscription.status === "canceled" || r.subscription.status === "past_due" || r.subscription.cancelAtPeriodEnd))
        .sort((a, b) => desc(a.subscription?.canceledAt ?? a.subscription?.updatedAt, b.subscription?.canceledAt ?? b.subscription?.updatedAt));
    } else {
      out = rows.sort((a, b) => desc(a.account.createdAt, b.account.createdAt));
    }
    return out.slice(0, limit);
  }

  /** @param {{ actorId: string, action: string, metadata?: Record<string, unknown> | null }} input */
  async adminAudit(input) {
    /** @type {AdminAuditEntry} */
    const row = { id: newId("aal"), actorType: "service", actorId: input.actorId, action: input.action, metadata: input.metadata ?? null, createdAt: this.now().toISOString() };
    this.data.adminAudit.push(row);
    this.persist();
    return row;
  }

  /** Newest first. @param {number} [limit] */
  async adminListAudit(limit = 50) {
    return [...this.data.adminAudit].reverse().slice(0, limit);
  }

  // --- usage metering ---
  /** @param {string} accountId @param {string} period @returns {Usage} */
  usageRow(accountId, period) {
    let row = this.data.usage.find((u) => u.accountId === accountId && u.period === period);
    if (!row) {
      row = { accountId, period, documents: 0, llmExplanations: 0, errorDocuments: 0 };
      this.data.usage.push(row);
    }
    return row;
  }

  /** @param {string} accountId @param {string} period */
  async getUsage(accountId, period) {
    const row = this.data.usage.find((u) => u.accountId === accountId && u.period === period);
    return row ? { errorDocuments: 0, ...row } : { accountId, period, documents: 0, llmExplanations: 0, errorDocuments: 0 };
  }

  /**
   * Atomically reserve `n` units of `field` if that keeps usage within `limit`.
   * @param {string} accountId @param {string} period @param {"documents" | "llmExplanations"} field @param {number} n @param {number} limit
   */
  async tryConsume(accountId, period, field, n, limit) {
    const row = this.usageRow(accountId, period);
    if (row[field] + n > limit) return { ok: false, used: row[field] };
    row[field] += n;
    this.persist();
    return { ok: true, used: row[field] };
  }

  /**
   * Meter invoices as the pricing page promises: an invoice (by SHA-256 of its bytes) counts once
   * per account and month, however often it is re-checked. Reserves one `documents` unit for each
   * hash not yet metered this period, all or nothing, within `limit`. `added` lists the hashes this
   * call metered, for unmeterDocuments if the work then fails. Rows from earlier months are
   * dropped: they only ever answer "already counted this month?".
   * @param {string} accountId @param {string} period @param {string[]} hashes @param {number} limit
   * @returns {Promise<MeterResult>}
   */
  async meterDocuments(accountId, period, hashes, limit) {
    const row = this.usageRow(accountId, period);
    const seen = new Set(this.data.meteredDocuments.filter((d) => d.accountId === accountId && d.period === period).map((d) => d.sha256));
    const added = [...new Set(hashes)].filter((h) => !seen.has(h));
    if (row.documents + added.length > limit) return { ok: false, used: row.documents, added: [] };
    this.data.meteredDocuments = this.data.meteredDocuments.filter((d) => d.accountId !== accountId || d.period >= period);
    for (const sha256 of added) this.data.meteredDocuments.push({ accountId, period, sha256, explained: false });
    row.documents += added.length;
    if (added.length) this.persist();
    return { ok: true, used: row.documents, added };
  }

  /** Undo meterDocuments for work that failed before producing a result. @param {string} accountId @param {string} period @param {string[]} hashes */
  async unmeterDocuments(accountId, period, hashes) {
    const drop = new Set(hashes);
    const before = this.data.meteredDocuments.length;
    this.data.meteredDocuments = this.data.meteredDocuments.filter((d) => !(d.accountId === accountId && d.period === period && drop.has(d.sha256)));
    const removed = before - this.data.meteredDocuments.length;
    if (removed) await this.release(accountId, period, "documents", removed);
  }

  /**
   * "Explained" counts per invoice: the first model call for an invoice this month reserves one
   * `llmExplanations` unit within `limit`; later calls for the same invoice (more long-tail rules,
   * a re-check) are free. An invoice that was never metered pays per call.
   * @param {string} accountId @param {string} period @param {string} sha256 @param {number} limit
   * @returns {Promise<{ ok: boolean, used: number, charged: boolean }>}
   */
  async meterExplained(accountId, period, sha256, limit) {
    const doc = this.data.meteredDocuments.find((d) => d.accountId === accountId && d.period === period && d.sha256 === sha256);
    if (doc?.explained) return { ok: true, used: this.usageRow(accountId, period).llmExplanations, charged: false };
    const r = await this.tryConsume(accountId, period, "llmExplanations", 1, limit);
    if (r.ok && doc) {
      doc.explained = true;
      this.persist();
    }
    return { ...r, charged: r.ok };
  }

  /**
   * Mark invoices metered this month whose check found errors; each counts once in
   * `errorDocuments` however often it is checked again. Hashes not metered this month are ignored.
   * @param {string} accountId @param {string} period @param {string[]} hashes @returns {Promise<number>} newly marked
   */
  async markDocumentsWithErrors(accountId, period, hashes) {
    const want = new Set(hashes);
    let marked = 0;
    for (const d of this.data.meteredDocuments) {
      if (d.accountId === accountId && d.period === period && want.has(d.sha256) && !d.hadErrors) {
        d.hadErrors = true;
        marked++;
      }
    }
    if (marked) {
      const row = this.usageRow(accountId, period);
      row.errorDocuments = (row.errorDocuments ?? 0) + marked;
      this.persist();
    }
    return marked;
  }

  /** Give back units reserved for work that was refused before it ran. @param {string} accountId @param {string} period @param {"documents" | "llmExplanations"} field @param {number} n */
  async release(accountId, period, field, n) {
    const row = this.usageRow(accountId, period);
    row[field] = Math.max(0, row[field] - n);
    this.persist();
  }
}

export class FileStore extends MemoryStore {
  /** @param {string} file @param {{ now?: () => Date }} [opts] */
  constructor(file, opts = {}) {
    const data = fs.existsSync(file) ? /** @type {Data} */ ({ ...emptyData(), ...JSON.parse(fs.readFileSync(file, "utf8")) }) : emptyData();
    super({ ...opts, data });
    this.file = file;
  }

  persist() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
}
