// @ts-check
// The paid API as an OpenAPI 3.1 document, served at GET /v1/openapi.json (public). Invoicing
// software vendors on the metered `api` plan generate their client from it, import it into
// Postman or Insomnia, or read it as the reference. Written by hand from server.mjs's routes;
// openapi.test.mjs fails when a customer-facing route in server.mjs is missing here, or when a path
// here answers 404 on the real handler, so the two cannot drift apart unseen.
// Operator routes (/v1/admin/*, /api/admin/*) and the Paddle webhook are left out on purpose:
// they are not for customers (OPERATOR_ROUTES below; the test checks the list too).
// Proprietary (see ../LICENSE, part 2).

/** Routes in server.mjs that the document leaves out, and why. */
export const OPERATOR_ROUTES = Object.freeze([
  { path: "/v1/admin/accounts", why: "operator: creates accounts and lists them (ADMIN_TOKEN, owner console)" },
  { path: "/v1/admin/usage/settle", why: "operator: month-end settlement" },
  { path: "/v1/admin/digest/send", why: "operator: sends the client summary emails" },
  { path: "/v1/admin/metrics", why: "operator: owner console metrics" },
  { path: "/v1/billing/webhook", why: "Paddle's notifications, signature-verified; not a customer call" },
]);

const LANGS = ["en", "de", "fr", "nl", "pl"];
/** Filled from server.mjs's own limits on each call, so the document states what the server enforces. */
let CONVERT_PROFILES = ["en16931"];
let BUILD_FORMATS = ["facturx"];
let MAX_BATCH = 0;
let MAX_FILE = 0;
let MAX_PDF = 0;
const CHECK_PROFILES = ["", "auto", "xrechnung", "peppol", "france", "slovakia"];

/** @param {string} description @param {unknown} [schema] */
const ok = (description, schema) => (schema ? { description, content: { "application/json": { schema } } } : { description });
const ref = (/** @type {string} */ name) => ({ $ref: `#/components/schemas/${name}` });
const err = (/** @type {string} */ name) => ({ $ref: `#/components/responses/${name}` });
const q = (/** @type {string} */ name, /** @type {Record<string, unknown>} */ schema, /** @type {string} */ description) => ({ name, in: "query", required: false, schema, description });
const jsonBody = (/** @type {unknown} */ schema, required = true) => ({ required, content: { "application/json": { schema } } });
const PUBLIC = { security: [] };

/** Usage headers on every metered answer (server.mjs usageHeaders). */
const USAGE_HEADERS = {
  "x-usage-documents-used": { $ref: "#/components/headers/DocumentsUsed" },
  "x-usage-documents-limit": { $ref: "#/components/headers/DocumentsLimit" },
  "x-usage-documents-charged": { $ref: "#/components/headers/DocumentsCharged" },
  "x-usage-explained-used": { $ref: "#/components/headers/ExplainedUsed" },
  "x-usage-explained-limit": { $ref: "#/components/headers/ExplainedLimit" },
  "x-usage-amount-cents": { $ref: "#/components/headers/AmountCents" },
};

const checkParams = () => [
  q("lang", { type: "string", enum: LANGS, default: "en" }, "Language of the explanations."),
  q("profile", { type: "string", enum: CHECK_PROFILES, default: "" }, "Rule profile on top of EN 16931; `auto` detects it from the file's specification identifier (BT-24)."),
  q("fix", { type: "string", enum: ["0", "1", "true"] }, "1: also return the safely corrected file, each fix re-validated. Not with explain=0."),
  q("explain", { type: "string", enum: ["0", "1", "false", "true"], default: "1" }, "0: plain validation, the checker's own English text, billed as a validation unit on the `api` plan."),
  q("schematron", { type: "string", enum: ["0", "1"] }, "1: also run the official Schematron where this server has it installed."),
];
const invoiceBody = () => ({
  required: true,
  description: `One invoice: UBL or CII XML, or a Factur-X / ZUGFeRD PDF; at most ${MAX_FILE} bytes.`,
  content: {
    "application/xml": { schema: { type: "string" } },
    "application/pdf": { schema: { type: "string", format: "binary" } },
  },
});

/**
 * @param {{ convertProfiles: string[], buildFormats: string[], maxBatch: number, maxFile: number, maxPdf: number }} limits
 */
export function openApiDocument(limits) {
  ({ convertProfiles: CONVERT_PROFILES, buildFormats: BUILD_FORMATS, maxBatch: MAX_BATCH, maxFile: MAX_FILE, maxPdf: MAX_PDF } = limits);
  const CHECK_PARAMS = checkParams();
  const INVOICE_BODY = invoiceBody();
  return {
    openapi: "3.1.0",
    info: {
      title: "E-invoice Preflight Pro API",
      version: "1",
      summary: "Check EN 16931 e-invoices (XRechnung, Factur-X/ZUGFeRD, Peppol, France), explain each failed rule in plain language and return a safely corrected file.",
      description: [
        "Authenticate with `Authorization: Bearer <api key>`; keys come from sign-up or `POST /v1/keys` and are shown once.",
        "Errors are `{ error: { code, message } }`.",
        "Metering: one unit per invoice per month, counted by the SHA-256 of its bytes, so re-checking the same file in the same month is free. Every metered answer carries the `x-usage-*` headers; `GET /v1/billing/usage` returns the month's statement.",
        "Results are checks against published rule sets, not legal or tax advice.",
      ].join("\n\n"),
      license: { name: "Proprietary", identifier: "LicenseRef-Proprietary" },
    },
    servers: [{ url: "/", description: "This server" }],
    security: [{ apiKey: [] }],
    tags: [
      { name: "check", description: "Check, explain, fix and view invoices (metered)." },
      { name: "convert", description: "Plain PDF invoice to Factur-X / ZUGFeRD, CII or UBL." },
      { name: "clients", description: "An accountant's clients, batches and history." },
      { name: "account", description: "Account, keys, usage and billing." },
      { name: "public", description: "No key needed." },
    ],
    paths: {
      "/healthz": { get: { tags: ["public"], ...PUBLIC, operationId: "health", summary: "Liveness.", responses: { 200: ok("Up.", { type: "object", properties: { ok: { type: "boolean" } } }) } } },
      "/v1/openapi.json": { get: { tags: ["public"], ...PUBLIC, operationId: "openapi", summary: "This document.", responses: { 200: ok("OpenAPI 3.1 document.", { type: "object" }) } } },
      "/v1/legal": { get: { tags: ["public"], ...PUBLIC, operationId: "legal", summary: "Current Terms, Privacy Policy, DPA and Impressum: titles, versions and URLs.", responses: { 200: ok("Legal documents.", ref("Legal")) } } },
      "/v1/signup": {
        post: {
          tags: ["public"], ...PUBLIC, operationId: "signup", summary: "Start a trial; returns the first API key (shown once).",
          requestBody: jsonBody({ type: "object", required: ["name", "acceptTerms"], properties: { name: { type: "string", maxLength: 200 }, acceptTerms: { const: true }, termsVersion: { type: "string", description: "The version read; 409 terms_changed if it is stale." } } }),
          responses: { 201: ok("Account and key.", { type: "object", properties: { account: ref("Account"), apiKey: { type: "string" } } }), 400: err("Error"), 403: err("Error"), 409: err("Error"), 429: err("Error") },
        },
      },
      "/v1/signin/options": { get: { tags: ["public"], ...PUBLIC, operationId: "signinOptions", summary: "Which sign-in methods are on.", responses: { 200: ok("Options.", { type: "object", properties: { email: { type: "boolean" } } }) } } },
      "/v1/signin/email": {
        post: {
          tags: ["public"], ...PUBLIC, operationId: "signinEmail", summary: "Send a one-time sign-in link to a verified address (always 202, no account enumeration).",
          requestBody: jsonBody({ type: "object", required: ["email"], properties: { email: { type: "string", format: "email" }, lang: { type: "string", enum: LANGS } } }),
          responses: { 202: ok("Accepted.", { type: "object", properties: { sent: { type: "boolean" } } }), 429: err("Error"), 503: err("Error") },
        },
      },
      "/v1/signin/redeem": {
        post: {
          tags: ["public"], ...PUBLIC, operationId: "signinRedeem", summary: "Exchange a sign-in link's token for a new API key.",
          requestBody: jsonBody({ type: "object", required: ["token"], properties: { token: { type: "string" } } }),
          responses: { 201: ok("Account and key.", { type: "object", properties: { account: ref("Account"), apiKey: { type: "string" } } }), 400: err("Error"), 503: err("Error") },
        },
      },
      "/v1/upload/info": {
        post: {
          tags: ["public"], ...PUBLIC, operationId: "uploadInfo", summary: "A client upload link's firm and client names (the link's token is the credential).",
          requestBody: jsonBody({ type: "object", required: ["token"], properties: { token: { type: "string" } } }),
          responses: { 200: ok("The link.", { type: "object", properties: { firm: { type: "string" }, client: { type: "string" }, expiresAt: { type: "string", format: "date-time" }, maxFiles: { type: "integer" }, maxFileBytes: { type: "integer" } } }), 400: err("Error"), 404: err("Error"), 429: err("Error") },
        },
      },
      "/v1/upload": {
        post: {
          tags: ["public"], ...PUBLIC, operationId: "upload", summary: "A client sends invoices through its upload link; checked with the built-in texts, metered to the firm, saved to the client's history.",
          parameters: [q("lang", { type: "string", enum: LANGS, default: "en" }, "Language of the result.")],
          requestBody: jsonBody({ type: "object", required: ["token", "documents"], properties: { token: { type: "string" }, documents: { type: "array", minItems: 1, maxItems: 20, items: { type: "object", required: ["content"], properties: { name: { type: "string" }, content: { type: "string" }, encoding: { type: "string", enum: ["base64"] } } } } } }),
          responses: { 201: ok("Each file's verdict.", { type: "object", properties: { totals: { type: "object" }, files: { type: "array", items: { type: "object" } } } }), 400: err("Error"), 404: err("Error"), 413: err("Error"), 429: err("Error") },
        },
      },
      "/v1/email/verify": {
        post: {
          tags: ["public"], ...PUBLIC, operationId: "emailVerify", summary: "Confirm a sign-in address from its link's token.",
          requestBody: jsonBody({ type: "object", required: ["token"], properties: { token: { type: "string" } } }),
          responses: { 200: ok("Confirmed.", { type: "object", properties: { email: { type: "string" } } }), 400: err("Error"), 409: err("Error"), 503: err("Error") },
        },
      },
      "/v1/billing/plans": { get: { tags: ["public"], ...PUBLIC, operationId: "plans", summary: "The pricing table: plans, limits and whether checkout is on.", responses: { 200: ok("Plans.", ref("PlanCatalog")) } } },

      "/v1/check": {
        post: {
          tags: ["check"], operationId: "check", summary: "Check one invoice; explained findings and, with fix=1, a safely corrected file. 1 unit.",
          parameters: [...CHECK_PARAMS, q("name", { type: "string", maxLength: 200 }, "File name shown in the result.")],
          requestBody: INVOICE_BODY,
          responses: { 200: { ...ok("The check.", ref("CheckResult")), headers: USAGE_HEADERS }, 400: err("Error"), 401: err("Error"), 413: err("Error"), 429: err("Error") },
        },
      },
      "/v1/view": {
        post: {
          tags: ["check"], operationId: "view", summary: "The invoice as a printable HTML page with each finding on its field. Metered as /v1/check.",
          parameters: [...CHECK_PARAMS.filter((p) => p.name !== "fix"), q("name", { type: "string", maxLength: 200 }, "File name.")],
          requestBody: INVOICE_BODY,
          responses: {
            200: { description: "Script-free HTML page; `x-check-status` is pass or fail.", content: { "text/html": { schema: { type: "string" } } }, headers: { ...USAGE_HEADERS, "x-check-status": { schema: { type: "string", enum: ["pass", "fail"] } } } },
            400: err("Error"), 401: err("Error"), 413: err("Error"), 429: err("Error"),
          },
        },
      },
      "/v1/convert": {
        post: {
          tags: ["convert"], operationId: "convert", summary: "Read a plain PDF invoice into a draft, each value with the line it came from. Unmetered.",
          parameters: [q("profile", { type: "string", enum: CONVERT_PROFILES, default: "en16931" }, "Target profile.")],
          requestBody: { required: true, description: `A PDF, at most ${MAX_PDF} bytes.`, content: { "application/pdf": { schema: { type: "string", format: "binary" } } } },
          responses: { 200: ok("The draft, each value with its source line, and what is left to confirm.", ref("ConvertResult")), 400: err("Error"), 401: err("Error"), 413: err("Error"), 415: err("Error") },
        },
      },
      "/v1/convert/build": {
        post: {
          tags: ["convert"], operationId: "convertBuild", summary: "Build the confirmed draft as Factur-X, CII or UBL and check it. 1 unit when built; unmetered when the draft cannot be built.",
          parameters: [q("lang", { type: "string", enum: LANGS, default: "en" }, "Language of the explanations.")],
          requestBody: jsonBody({
            type: "object", required: ["draft"],
            properties: {
              draft: { ...ref("Draft"), description: "The draft from POST /v1/convert, completed." },
              format: { type: "string", enum: BUILD_FORMATS, default: "facturx" },
              profile: { type: "string", enum: CONVERT_PROFILES, default: "en16931" },
              clientId: { type: "string", description: "Also save the built file to this client's history." },
            },
          }),
          responses: {
            200: {
              ...ok("Built and checked (ok: true), or the draft's errors (ok: false).", ref("BuildResult")),
              headers: USAGE_HEADERS,
            },
            400: err("Error"), 401: err("Error"), 404: err("Error"), 429: err("Error"),
          },
        },
      },

      "/v1/clients": {
        get: { tags: ["clients"], operationId: "listClients", summary: "Every client.", responses: { 200: ok("Clients.", { type: "object", properties: { items: { type: "array", items: ref("Client") } } }), 401: err("Error") } },
        post: {
          tags: ["clients"], operationId: "createClient", summary: "Add a client (up to the plan's limit).",
          requestBody: jsonBody(ref("ClientInput")),
          responses: { 201: ok("The client.", ref("Client")), 400: err("Error"), 401: err("Error"), 403: err("Error") },
        },
      },
      "/v1/clients/import": {
        post: {
          tags: ["clients"], operationId: "importClients", summary: "A client list from a CSV export; dryRun=1 previews and writes nothing.",
          parameters: [q("dryRun", { type: "string", enum: ["1"] }, "Preview only.")],
          requestBody: jsonBody({ type: "object", required: ["csv"], properties: { csv: { type: "string" }, update: { type: "boolean" }, dryRun: { type: "boolean" } } }),
          responses: { 200: ok("Preview.", { type: "object" }), 201: ok("Imported: created, updated, skipped, errors, columns.", { type: "object" }), 400: err("Error"), 401: err("Error") },
        },
      },
      "/v1/clients/{clientId}": {
        parameters: [{ $ref: "#/components/parameters/clientId" }],
        get: { tags: ["clients"], operationId: "getClient", summary: "One client.", responses: { 200: ok("The client.", ref("Client")), 404: err("Error") } },
        patch: { tags: ["clients"], operationId: "updateClient", summary: "Change a client's fields.", requestBody: jsonBody(ref("ClientInput")), responses: { 200: ok("The client.", ref("Client")), 400: err("Error"), 404: err("Error") } },
        delete: { tags: ["clients"], operationId: "deleteClient", summary: "Delete a client and its history.", responses: { 204: ok("Deleted."), 404: err("Error") } },
      },
      "/v1/clients/{clientId}/upload-link": {
        parameters: [{ $ref: "#/components/parameters/clientId" }],
        get: { tags: ["clients"], operationId: "getUploadLink", summary: "The client's upload link: when it expires and was last used (never the link).", responses: { 200: ok("The link, or null.", { type: "object", properties: { link: { type: ["object", "null"] } } }), 404: err("Error") } },
        post: {
          tags: ["clients"], operationId: "createUploadLink", summary: "Make the client's upload link (shown once; replaces any earlier link). With `email`, the link is also emailed to the client, naming the firm's confirmed sign-in address as its contact.",
          requestBody: jsonBody({ type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 365, default: 90 }, email: { type: "string", format: "email", description: "Send the new link to this one address (the client)." }, lang: { type: "string", enum: ["en", "de", "fr", "nl", "pl"], description: "The email's language; English when unknown." } } }, false),
          responses: { 201: ok("The link and its token; with `email`, whether it was sent.", { type: "object", properties: { link: { type: "object" }, token: { type: "string" }, path: { type: "string" }, url: { type: ["string", "null"] }, emailed: { type: "boolean" }, emailedTo: { type: "string" } } }), 400: err("Error"), 404: err("Error"), 409: err("Error"), 429: err("Error"), 503: err("Error") },
        },
        delete: { tags: ["clients"], operationId: "deleteUploadLink", summary: "Stop the client's upload link.", responses: { 204: ok("Stopped."), 404: err("Error") } },
      },
      "/v1/clients/{clientId}/batches": {
        parameters: [{ $ref: "#/components/parameters/clientId" }],
        post: {
          tags: ["clients"], operationId: "checkBatch", summary: `Check up to ${MAX_BATCH} invoices for a client and save the run. 1 unit per distinct invoice.`,
          parameters: CHECK_PARAMS,
          requestBody: jsonBody({
            type: "object", required: ["documents"],
            properties: { documents: { type: "array", minItems: 1, maxItems: MAX_BATCH, items: { type: "object", required: ["content"], properties: { name: { type: "string" }, content: { type: "string" }, encoding: { type: "string", enum: ["utf8", "base64"] } } } } },
          }),
          responses: { 201: { ...ok("The run and each file's result.", { type: "object", properties: { run: ref("Run"), results: { type: "array", items: ref("CheckResult") }, jobs: { type: "array", description: "Present only when the batch holds a final invoice (876, 877).", items: ref("Job") } } }), headers: USAGE_HEADERS }, 400: err("Error"), 404: err("Error"), 413: err("Error"), 429: err("Error") },
        },
      },
      "/v1/clients/{clientId}/history": {
        parameters: [{ $ref: "#/components/parameters/clientId" }],
        get: {
          tags: ["clients"], operationId: "clientHistory", summary: "A client's runs, newest first.",
          parameters: [q("limit", { type: "integer", default: 20 }, "Page size."), q("before", { type: "string" }, "The previous page's nextCursor.")],
          responses: { 200: ok("A page of runs.", { type: "object", properties: { items: { type: "array", items: ref("Run") }, nextCursor: { type: ["string", "null"] } } }), 404: err("Error") },
        },
      },
      "/v1/clients/{clientId}/runs/{runId}": {
        parameters: [{ $ref: "#/components/parameters/clientId" }, { name: "runId", in: "path", required: true, schema: { type: "string" } }],
        get: { tags: ["clients"], operationId: "getRun", summary: "One run.", responses: { 200: ok("The run.", ref("Run")), 404: err("Error") } },
      },
      "/v1/dashboard": {
        get: {
          tags: ["clients"], operationId: "dashboard", summary: "Every client's status, pass rate and top failing rules over a window. Unmetered.",
          parameters: [q("days", { type: "integer", default: 30 }, "Window in days."), q("format", { type: "string", enum: ["json", "csv"], default: "json" }, "csv: one row per client."), q("lang", { type: "string", enum: LANGS }, "CSV header language.")],
          responses: { 200: { description: "The dashboard.", content: { "application/json": { schema: ref("Dashboard") }, "text/csv": { schema: { type: "string" } } } }, 401: err("Error") },
        },
      },

      "/v1/account": { get: { tags: ["account"], operationId: "account", summary: "Account, plan, this month's usage, subscription and purchasable plans.", responses: { 200: ok("The account.", ref("AccountView")), 401: err("Error") } } },
      "/v1/account/email": {
        post: { tags: ["account"], operationId: "setEmail", summary: "Add a sign-in address; a verification link is sent.", requestBody: jsonBody({ type: "object", required: ["email"], properties: { email: { type: "string", format: "email" }, lang: { type: "string", enum: LANGS } } }), responses: { 200: ok("Already verified.", { type: "object" }), 202: ok("Link sent.", { type: "object" }), 400: err("Error"), 429: err("Error"), 503: err("Error") } },
        delete: { tags: ["account"], operationId: "removeEmail", summary: "Remove the sign-in address.", responses: { 204: ok("Removed.") } },
      },
      "/v1/account/digest": {
        put: { tags: ["account"], operationId: "setDigest", summary: "The client summary email: off, weekly or monthly.", requestBody: jsonBody({ type: "object", required: ["digest"], properties: { digest: { type: "string", enum: ["off", "weekly", "monthly"] }, lang: { type: "string", enum: LANGS } } }), responses: { 200: ok("Saved.", { type: "object", properties: { digest: { type: "string" }, lang: { type: "string" } } }), 400: err("Error"), 409: err("Error") } },
      },
      "/v1/keys": {
        get: { tags: ["account"], operationId: "listKeys", summary: "Active API keys (prefix and name; the secret is never shown again).", responses: { 200: ok("Keys.", { type: "object", properties: { items: { type: "array", items: ref("ApiKey") } } }) } },
        post: { tags: ["account"], operationId: "createKey", summary: "A new API key, shown once.", requestBody: jsonBody({ type: "object", properties: { name: { type: "string", maxLength: 100 } } }, false), responses: { 201: ok("The key.", { allOf: [ref("ApiKey"), { type: "object", properties: { apiKey: { type: "string" } } }] }), 403: err("Error") } },
      },
      "/v1/keys/{keyId}": {
        parameters: [{ name: "keyId", in: "path", required: true, schema: { type: "string" } }],
        delete: { tags: ["account"], operationId: "revokeKey", summary: "Revoke a key.", responses: { 204: ok("Revoked."), 404: err("Error") } },
      },
      "/v1/billing/usage": {
        get: {
          tags: ["account"], operationId: "usage", summary: "A month's metered statement and its settlement; any plan may read it, only the `api` plan is billed by it.",
          parameters: [q("period", { type: "string", pattern: "^\\d{4}-(0[1-9]|1[0-2])$" }, "YYYY-MM; this month by default.")],
          responses: { 200: ok("The statement.", { allOf: [{ type: "object", required: ["metered"], properties: { metered: { type: "boolean", description: "true on the `api` plan: this statement is what the month is billed by." } } }, ref("UsageStatement")] }), 400: err("Error") },
        },
      },
      "/v1/billing/checkout": {
        post: { tags: ["account"], operationId: "checkout", summary: "A hosted checkout URL for a plan (503 while paid plans are off).", requestBody: jsonBody({ type: "object", required: ["plan", "email"], properties: { plan: { type: "string" }, interval: { type: "string", enum: ["month", "year"] }, email: { type: "string", format: "email" }, promoCode: { type: "string" } } }), responses: { 201: ok("Checkout.", { type: "object", properties: { url: { type: "string", format: "uri" } } }), 400: err("Error"), 503: err("Error") } },
      },
      "/v1/billing/portal": {
        post: { tags: ["account"], operationId: "portal", summary: "A link to manage or cancel the subscription.", responses: { 200: ok("Portal.", { type: "object", properties: { url: { type: "string", format: "uri" } } }), 404: err("Error"), 503: err("Error") } },
      },
    },
    components: {
      securitySchemes: { apiKey: { type: "http", scheme: "bearer", description: "An API key from sign-up or POST /v1/keys." } },
      parameters: { clientId: { name: "clientId", in: "path", required: true, schema: { type: "string" } } },
      headers: {
        DocumentsUsed: { description: "Invoices counted this month.", schema: { type: "string" } },
        DocumentsLimit: { description: "The plan's monthly invoices.", schema: { type: "string" } },
        DocumentsCharged: { description: "Units this request took (0 for a file already counted this month).", schema: { type: "string" } },
        ExplainedUsed: { description: "Model explanations this month.", schema: { type: "string" } },
        ExplainedLimit: { description: "The plan's monthly model explanations.", schema: { type: "string" } },
        AmountCents: { description: "`api` plan only: usage so far this month in euro cents, before the minimum is credited.", schema: { type: "string" } },
      },
      responses: { Error: { description: "An error.", content: { "application/json": { schema: ref("Error") } } } },
      schemas: {
        Error: { type: "object", required: ["error"], properties: { error: { type: "object", required: ["code", "message"], properties: { code: { type: "string" }, message: { type: "string" } } } } },
        Account: {
          type: "object", required: ["id", "name", "plan", "createdAt"],
          properties: {
            id: { type: "string" }, name: { type: "string" }, plan: { type: "string", description: "The plan key." }, createdAt: { type: "string", format: "date-time" },
            termsVersion: { type: ["string", "null"], description: "The Terms version accepted at sign-up." },
            email: { type: ["string", "null"], description: "The verified sign-in address." }, emailVerifiedAt: { type: ["string", "null"] },
            digest: { type: "string", enum: ["off", "weekly", "monthly"] }, digestLang: { type: ["string", "null"] },
          },
        },
        ApiKey: {
          type: "object", required: ["id", "name", "prefix", "createdAt"],
          properties: {
            id: { type: "string" }, accountId: { type: "string" }, name: { type: "string" }, prefix: { type: "string", description: "The key's first characters, to tell keys apart." },
            createdAt: { type: "string", format: "date-time" }, lastUsedAt: { type: ["string", "null"] }, revokedAt: { type: ["string", "null"] },
          },
        },
        ClientInput: { type: "object", properties: { name: { type: "string", maxLength: 200 }, country: { type: "string", maxLength: 2 }, vatId: { type: "string", maxLength: 30 }, reference: { type: "string", maxLength: 100 }, size: { type: "string", enum: ["large", "small", "micro", ""] } } },
        Client: {
          type: "object", required: ["id", "name"],
          properties: {
            id: { type: "string" }, accountId: { type: "string" }, name: { type: "string" }, country: { type: "string" }, vatId: { type: "string" }, reference: { type: "string" },
            size: { type: "string", enum: ["large", "small", "micro", ""], description: "Size class for the client's e-invoicing start date; empty when not set." }, createdAt: { type: "string", format: "date-time" },
          },
        },
        RunFile: {
          type: "object", required: ["file", "sha256", "status", "rules"],
          description: "What the history keeps of a checked file: name, hashes, verdict and rule ids, never its contents.",
          properties: {
            file: { type: "string" }, sha256: { type: "string" }, bytes: { type: "integer" }, status: { type: "string", enum: ["pass", "fail"] },
            rules: { type: "array", items: { type: "string" } }, blocking: { type: "integer", description: "Findings that block the file (errors, not warnings)." },
            fixesApplied: { type: "array", items: { type: "string" } }, fixedSha256: { type: ["string", "null"] }, fixedStatus: { type: ["string", "null"], enum: ["pass", "fail", null] },
            origin: { type: "string", enum: ["convert"], description: "Set when the file was built by POST /v1/convert/build." },
            format: { type: "string", enum: ["facturx", "cii", "ubl"] }, xmlSha256: { type: "string", description: "Converted files: the SHA-256 of the XML, the metering key." },
          },
        },
        JobInvoice: {
          type: "object", required: ["file", "number", "code", "net", "gross", "due"],
          description: "One invoice of a construction job. Amounts in cents of the invoice's currency; null when the file has none.",
          properties: {
            file: { type: "string" }, number: { type: "string", description: "BT-1." }, code: { type: "string", description: "BT-3 type code: 875 or 326 for progress invoices, 876 or 877 for final invoices." },
            net: { type: ["integer", "null"], description: "BT-109." }, gross: { type: ["integer", "null"], description: "BT-112." }, due: { type: ["integer", "null"], description: "BT-115." },
          },
        },
        JobFinding: {
          type: "object", required: ["rule", "severity", "message"],
          properties: { rule: { type: "string", description: "PRO-JOB-001 to PRO-JOB-006 (pro/progress.mjs)." }, severity: { type: "string", enum: ["warning", "information"], description: "Never blocking: each file's own verdict is the checker's." }, message: { type: "string", description: "In the request's `lang`." } },
        },
        Job: {
          type: "object", required: ["final", "settles", "missing", "expected", "expectedNet", "deducted", "status", "findings"],
          description: "A final invoice (876, 877) read against the progress invoices in the same batch that it settles. Amounts in cents.",
          properties: {
            final: { allOf: [ref("JobInvoice"), { type: "object", required: ["prepaid", "minusLines"], properties: { prepaid: { type: "integer", description: "BT-113." }, minusLines: { type: "integer", description: "The sum of its negative line net amounts, as a positive number." } } }] },
            settles: { type: "array", items: ref("JobInvoice"), description: "The progress invoices counted." },
            missing: { type: "array", items: { type: "string" }, description: "Invoice numbers it names in BT-25 that are not in the batch." },
            expected: { type: ["integer", "null"], description: "What the settled invoices asked for (sum of BT-115)." },
            expectedNet: { type: ["integer", "null"] },
            deducted: { type: "integer", description: "BT-113 when above zero, else 0." },
            status: { type: "string", enum: ["ok", "check", "incomplete"] },
            findings: { type: "array", items: ref("JobFinding") },
          },
        },
        LegalDoc: {
          type: "object", required: ["title", "version", "url", "translations"],
          properties: {
            title: { type: "string" }, version: { type: "string", description: "Send as `termsVersion` at sign-up." }, url: { type: "string", description: "The governing English text." },
            translations: { type: "object", description: "Convenience translations by language code; the English text governs.", additionalProperties: { type: "object", required: ["title", "url"], properties: { title: { type: "string" }, url: { type: "string" } } } },
          },
        },
        Legal: {
          type: "object", required: ["terms", "privacy", "dpa", "impressum"],
          properties: {
            terms: ref("LegalDoc"), privacy: ref("LegalDoc"), dpa: ref("LegalDoc"),
            impressum: {
              type: "object", required: ["url", "translations", "complete", "missing"],
              properties: {
                url: { type: "string" },
                translations: { type: "object", additionalProperties: { type: "object", required: ["url"], properties: { url: { type: "string" } } } },
                complete: { type: "boolean", description: "False until the provider identification is filled in; sign-ups stay closed in production until then." },
                missing: { type: "array", items: { type: "string" }, description: "The provider fields still blank." },
              },
            },
          },
        },
        RunJob: {
          type: "object", required: ["file", "status"],
          description: "A construction final invoice (876, 877) against the progress invoices it settles.",
          properties: { file: { type: "string" }, status: { type: "string", enum: ["ok", "check", "incomplete"] }, rules: { type: "array", items: { type: "string" } }, settles: { type: "array", items: { type: "string" } }, missing: { type: "integer" } },
        },
        Run: {
          type: "object", required: ["id", "clientId", "createdAt", "totals", "files"],
          properties: {
            id: { type: "string" }, accountId: { type: "string" }, clientId: { type: "string" }, createdAt: { type: "string", format: "date-time" }, lang: { type: "string" }, profile: { type: "string" },
            totals: { type: "object", required: ["files", "passed", "failed"], properties: { files: { type: "integer" }, passed: { type: "integer" }, failed: { type: "integer" }, fixable: { type: "integer" } } },
            files: { type: "array", items: ref("RunFile") }, jobs: { type: "array", items: ref("RunJob") },
          },
        },
        PlanLimits: {
          type: "object",
          properties: { documentsPerMonth: { type: "integer" }, llmExplanationsPerMonth: { type: "integer" }, clients: { type: "integer" }, apiKeys: { type: "integer" } },
        },
        MeterRates: {
          type: "object", description: "The `api` plan's usage rates, in euro cents.",
          properties: { validationCents: { type: "number", description: "Per invoice validated." }, explainedCents: { type: "number", description: "Per invoice with errors explained." }, minimumCents: { type: "integer", description: "Paid in advance each month and credited against usage." } },
        },
        Plan: {
          type: "object", required: ["key", "name", "priceCents", "currency", "purchasable", "limits"],
          description: "A row of the pricing table.",
          properties: {
            key: { type: "string" }, name: { type: "string" }, description: { type: "string" }, priceCents: { type: "integer", description: "Monthly price in the currency's cents." },
            annualPriceCents: { type: ["integer", "null"] }, currency: { type: "string" }, purchasable: { type: "boolean" }, limits: ref("PlanLimits"),
            metered: { ...ref("MeterRates"), description: "Only on the `api` plan: its usage rates." },
          },
        },
        PlanCatalog: { type: "object", required: ["available", "items"], properties: { available: { type: "boolean", description: "false while checkout is off." }, items: { type: "array", items: ref("Plan") } } },
        AccountPlan: {
          type: "object", required: ["key", "name"],
          description: "The plan in force, with its limits flattened.",
          properties: {
            key: { type: "string" }, name: { type: "string" }, description: { type: "string" }, priceCents: { type: "integer" }, annualPriceCents: { type: ["integer", "null"] },
            purchasable: { type: "boolean" }, metered: { type: "boolean", description: "true on the `api` plan." },
            documentsPerMonth: { type: "integer" }, llmExplanationsPerMonth: { type: "integer" }, clients: { type: "integer" }, apiKeys: { type: "integer" },
          },
        },
        Usage: {
          type: "object", required: ["period", "documents", "llmExplanations"],
          properties: {
            accountId: { type: "string" }, period: { type: "string", description: "YYYY-MM" }, documents: { type: "integer", description: "Invoices counted this month." },
            llmExplanations: { type: "integer" }, errorDocuments: { type: "integer", description: "Of `documents`, those a check found errors in." },
          },
        },
        Settlement: {
          type: "object", description: "The month's usage charge once the month is settled.",
          properties: { status: { type: "string", enum: ["pending", "charged", "failed", "none", "skipped"] }, amountCents: { type: "integer" }, reason: { type: ["string", "null"] }, finishedAt: { type: ["string", "null"] } },
        },
        UsageStatement: {
          type: "object", required: ["period", "currency", "validations", "explained", "usageCents", "minimumCents", "overageCents", "totalCents", "settlement"],
          properties: {
            period: { type: "string" }, currency: { type: "string" },
            validations: { type: "integer", description: "Invoices billed as validation units." }, explained: { type: "integer", description: "Invoices billed as explained units." },
            validationCents: { type: "integer" }, explainedCents: { type: "integer" }, usageCents: { type: "integer", description: "Usage before the minimum is credited." },
            minimumCents: { type: "integer" }, overageCents: { type: "integer", description: "Usage above the minimum, charged at settlement." }, totalCents: { type: "integer" },
            settlement: { oneOf: [{ type: "null" }, ref("Settlement")] },
          },
        },
        Subscription: {
          type: "object",
          properties: { plan: { type: "string" }, status: { type: "string" }, currentPeriodEnd: { type: ["string", "null"] }, cancelAtPeriodEnd: { type: "boolean" } },
        },
        AccountView: {
          type: "object", required: ["account", "plan", "usage", "billing"],
          properties: {
            account: ref("Account"), plan: ref("AccountPlan"), usage: ref("Usage"),
            meter: { ...ref("UsageStatement"), description: "Only on the `api` plan: this month's statement so far." },
            subscription: { oneOf: [{ type: "null" }, ref("Subscription")] }, graceUntil: { type: ["string", "null"], description: "Paid features stay on until then after a failed payment." },
            billing: { type: "object", properties: { available: { type: "boolean" }, plans: { type: "array", items: ref("Plan") } } },
          },
        },
        RuleCount: { type: "object", required: ["rule", "files"], properties: { rule: { type: "string" }, files: { type: "integer" } } },
        Mandate: {
          type: "object", required: ["date", "basis"],
          description: "When the client must start issuing structured e-invoices.",
          properties: { date: { type: "string", format: "date" }, basis: { type: "string", enum: ["size", "all"] }, size: { type: "string" }, page: { type: "string", description: "The page that explains the mandate." } },
        },
        ClientSummary: {
          type: "object", required: ["id", "name", "status"],
          properties: {
            id: { type: "string" }, name: { type: "string" }, country: { type: "string" }, vatId: { type: "string" }, reference: { type: "string" },
            status: { type: "string", enum: ["attention", "ok", "idle", "never"], description: "attention: a file checked in the window still fails, or a final invoice's deduction needs checking; idle: not checked in the window." },
            lastCheckedAt: { type: ["string", "null"] }, runs: { type: "integer" }, files: { type: "integer" }, passed: { type: "integer" }, failed: { type: "integer" },
            fixedToPass: { type: "integer" }, open: { type: "integer" }, passRate: { type: ["number", "null"] }, topRules: { type: "array", items: ref("RuleCount") },
            openFiles: { type: "array", items: { type: "object", properties: { file: { type: "string" }, sha256: { type: "string" }, checkedAt: { type: "string" }, rules: { type: "array", items: { type: "string" } }, blocking: { type: "integer" } } } },
            jobs: { type: "integer" }, jobsToCheck: { type: "integer" },
            openJobs: { type: "array", items: { type: "object", properties: { file: { type: "string" }, checkedAt: { type: "string" }, rules: { type: "array", items: { type: "string" } }, settles: { type: "array", items: { type: "string" } } } } },
            size: { type: "string" }, mandate: { oneOf: [{ type: "null" }, ref("Mandate")] }, mandateInDays: { type: ["integer", "null"] }, sizeMissing: { type: "boolean" },
          },
        },
        Dashboard: {
          type: "object", required: ["days", "since", "generatedAt", "totals", "topRules", "clients"],
          properties: {
            days: { type: "integer" }, since: { type: "string" }, generatedAt: { type: "string" },
            totals: {
              type: "object",
              properties: Object.fromEntries([
                ...["clients", "attention", "ok", "idle", "never", "runs", "files", "passed", "failed", "fixedToPass", "open", "jobs", "jobsToCheck", "issuing", "issuingSoon", "sizeMissing"].map((k) => [k, { type: "integer" }]),
                ["passRate", { type: ["number", "null"] }], ["nextIssuingDate", { type: ["string", "null"] }],
              ]),
            },
            topRules: { type: "array", items: ref("RuleCount") }, clients: { type: "array", items: ref("ClientSummary") },
          },
        },
        Party: {
          type: "object",
          properties: {
            name: { type: "string" }, street: { type: "string" }, street2: { type: "string" }, city: { type: "string" }, postal_code: { type: "string" },
            country: { type: "string", description: "ISO 3166-1 alpha-2, e.g. DE." }, vat_id: { type: "string" }, tax_number: { type: "string" }, company_id: { type: "string" },
            legal_id: { type: "string", description: "BT-30 / BT-47, e.g. the French SIREN." }, legal_scheme: { type: "string" },
            endpoint: { type: "object", properties: { scheme: { type: "string", description: "EAS code, e.g. EM or 0204." }, id: { type: "string" } } },
            contact: { type: "object", properties: { name: { type: "string" }, phone: { type: "string" }, email: { type: "string" } } },
          },
        },
        Adjustment: {
          type: "object", description: "An allowance (discount) or charge: a reason and an amount, or on a line a percent of quantity x price.",
          properties: {
            reason: { type: "string" }, amount: { type: "number" }, percent: { type: "number" },
            tax_percent: { type: "number" }, tax_category: { type: "string" }, tax_reason: { type: "string" }, tax_reason_code: { type: "string" }, hr_label: { type: "string" },
          },
        },
        DraftLine: {
          type: "object", required: ["description", "unit_price"],
          properties: {
            id: { type: "string" }, description: { type: "string" }, quantity: { type: "number", default: 1 }, unit: { type: "string", description: "UN/ECE code (C62, HUR, MTR...) or hours/days/pieces." },
            unit_price: { type: "number" }, tax_percent: { type: "number" }, tax_category: { type: "string", description: "S, Z, E, AE, K, G, O or L; from the rate when left out." },
            tax_reason: { type: "string" }, tax_reason_code: { type: "string", description: "VATEX code." }, hr_label: { type: "string" }, kpd: { type: "string" }, note: { type: "string" },
            allowances: { type: "array", items: ref("Adjustment") }, charges: { type: "array", items: ref("Adjustment") },
          },
        },
        Draft: {
          type: "object",
          description: "An invoice to build, the shape the creator reads. Fields the creator does not know are ignored; problems come back as `errors` and `warnings` with the field's path.",
          properties: {
            document_type: { type: "string", enum: ["invoice", "credit_note"] }, type_code: { type: "string", description: "380, 326, 386, 875, 876 or 877; 381 for a credit note." },
            number: { type: "string" }, issue_date: { type: "string", format: "date" }, issue_time: { type: "string" }, due_date: { type: "string", format: "date" }, delivery_date: { type: "string", format: "date" },
            currency: { type: "string", default: "EUR" }, buyer_reference: { type: "string", description: "BT-10, e.g. the Leitweg-ID." }, order_reference: { type: "string" }, terms: { type: "string" },
            note: { type: "string" }, notes: { type: "array", items: { type: "object", properties: { subject: { type: "string" }, text: { type: "string" } } } },
            seller: ref("Party"), buyer: ref("Party"),
            payment: { type: "object", properties: { means: { type: "string" }, iban: { type: "string" }, bic: { type: "string" }, account_name: { type: "string" }, reference: { type: "string" }, terms: { type: "string" } } },
            lines: { type: "array", items: ref("DraftLine") }, allowances: { type: "array", items: ref("Adjustment") }, charges: { type: "array", items: ref("Adjustment") },
            prepaid: { type: "number" }, preceding_invoices: { type: "array", items: { type: "object", properties: { number: { type: "string" }, date: { type: "string", format: "date" } } } },
            original_invoice: { type: "string" }, original_invoice_date: { type: "string", format: "date" },
            period: { type: "object", properties: { start: { type: "string", format: "date" }, end: { type: "string", format: "date" } } },
            delivery_address: { type: "object", properties: { name: { type: "string" }, street: { type: "string" }, street2: { type: "string" }, city: { type: "string" }, postal_code: { type: "string" }, country: { type: "string" } } },
            delivery_country: { type: "string" }, vat_on_debits: { type: "boolean" }, billing_mode: { type: "string", description: "France: BT-23." },
            process: { type: "string", description: "Croatia." }, operator: { type: "object", description: "Croatia: the person issuing the invoice.", properties: { name: { type: "string" }, oib: { type: "string" } } },
          },
        },
        Problem: { type: "object", required: ["path", "message"], properties: { path: { type: "string", description: "The draft field, e.g. seller.vat_id or lines[0].unit." }, message: { type: "string" } } },
        DraftField: {
          type: "object", required: ["path", "page", "line"],
          properties: { path: { type: "string" }, value: {}, page: { type: "integer" }, line: { type: "string", description: "The PDF line the value was read from." }, check: { type: "boolean", description: "true: confirm this value." }, note: { type: "string" } },
        },
        ConvertResult: {
          type: "object", required: ["profile", "readable"],
          properties: {
            profile: { type: "string" }, readable: { type: "boolean", description: "false when the PDF has no text layer (a scan)." },
            reason: { type: ["string", "null"], enum: ["not_pdf", "no_text", "already_einvoice", null], description: "already_einvoice: the PDF carries an e-invoice; check it with POST /v1/check instead." },
            pages: { type: "integer" }, draft: ref("Draft"), fields: { type: "array", items: ref("DraftField") }, locale: { type: "string" },
            exemption: { oneOf: [{ type: "null" }, { type: "object", properties: { category: { type: "string" }, reason: { type: "string" }, line: { type: "string" } } }] },
            printedTotals: {
              type: "object", description: "The totals printed on the PDF, to compare with the draft's.",
              properties: {
                net: { type: ["number", "null"] }, vat: { type: ["number", "null"] }, gross: { type: ["number", "null"] },
                vatRates: { type: "array", items: { type: "object", properties: { rate: { type: "number" }, amount: { type: "number" } } } },
                lineTotal: { type: ["number", "null"] }, allowances: { type: "array", items: { type: "number" } }, charges: { type: "array", items: { type: "number" } },
              },
            },
            checks: { type: "array", items: { type: "object", required: ["id", "ok"], properties: { id: { type: "string" }, ok: { type: "boolean" }, message: { type: "string" } } } },
            ready: { type: "boolean", description: "true when the draft builds, nothing is missing and the totals match the printed ones." },
            toConfirm: { type: "array", items: { type: "string" }, description: "Paths of values read with less certainty." },
            missing: { type: "array", items: ref("Problem") }, warnings: { type: "array", items: ref("Problem") },
          },
        },
        BuildTotals: {
          type: "object",
          description: "In the invoice currency, not cents.",
          properties: { net: { type: "number" }, tax: { type: "number" }, gross: { type: "number" }, prepaid: { type: "number" }, due: { type: "number", description: "gross less prepaid." }, allowances: { type: "number", description: "Document-level allowances." }, charges: { type: "number", description: "Document-level charges." }, taxable: { type: "number", description: "The VAT basis." } },
        },
        BuildResult: {
          type: "object", required: ["ok", "format", "profile"],
          properties: {
            ok: { type: "boolean" }, format: { type: "string" }, profile: { type: "string" }, filename: { type: "string" },
            contentType: { type: "string", enum: ["application/pdf", "application/xml"] }, content: { type: "string", contentEncoding: "base64" }, totals: ref("BuildTotals"),
            warnings: { type: "array", items: ref("Problem") }, errors: { type: "array", items: ref("Problem"), description: "ok: false only: why the draft cannot be built." },
            check: ref("CheckResult"), run: { ...ref("Run"), description: "Only with clientId: the run saved to the client's history." },
          },
        },
        Explanation: { type: "object", required: ["lang", "source", "title", "action"], properties: { lang: { type: "string" }, source: { type: "string", enum: ["template", "llm", "checker"] }, title: { type: "string" }, action: { type: "string" }, notice: { type: "string" }, url: { type: "string" } } },
        Finding: { type: "object", required: ["rule", "message"], properties: { rule: { type: "string" }, message: { type: "string" }, fix: { type: "string" }, path: { type: "string" }, severity: { type: "string" }, explanation: ref("Explanation") }, additionalProperties: true },
        CheckResult: {
          type: "object",
          required: ["file", "sha256", "bytes", "lang", "profile", "status", "findings"],
          properties: {
            file: { type: "string" }, sha256: { type: "string" }, bytes: { type: "integer" }, lang: { type: "string" }, profile: { type: "string" },
            profileDetected: { type: "boolean" }, status: { type: "string", enum: ["pass", "fail"] },
            explained: { type: "boolean", description: "false on a plain check (explain=0)." },
            findings: { type: "array", items: ref("Finding") }, schematron: { type: "string" },
            bmf: { type: "object", description: "XRechnung only: the BMF letter's kind of error." },
            fixes: {
              type: "object",
              properties: {
                applied: { type: "array", items: { type: "object" } }, skipped: { type: "array", items: { type: "object" } },
                diff: { type: "string" }, content: { type: "string", description: "The corrected file." }, sha256: { type: "string" },
                revalidation: { type: "object", properties: { status: { type: "string", enum: ["pass", "fail"] }, findings: { type: "array", items: ref("Finding") } } },
              },
            },
          },
        },
      },
    },
  };
}
