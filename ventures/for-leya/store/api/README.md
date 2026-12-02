# Petal & Wing order-intake API

AWS Lambda handlers (Node 20, no dependencies) that take an order from the
store, number it, re-estimate its price on the server, and let staff move it
through the lifecycle. **Nothing deploys from this folder**: these are the
handlers, a storage interface and the deploy notes. The store keeps working
without the API (checkout falls back to "Request your quote", which downloads
the order file).

| File | What |
| --- | --- |
| `orders.mjs` | `createOrder`, `getOrder`, `updateStatus`; validation, limits, CORS, `makeHandlers()` / `configure()` |
| `store.mjs` | `StoreAdapter` interface, `MemoryStore` (tests, local dev), `DynamoDbStore` (single table, SDK injected) |
| `openapi.yaml` | The HTTP contract |
| `orders.test.mjs` | `node --test store/api/orders.test.mjs` |

Order logic is not duplicated here: numbering, validation and the status
lifecycle come from `store/lib/order.mjs`, line normalisation and the price
estimate from `store/lib/cart.mjs` and `store/lib/pricing.mjs`.

## Routes

| Method and path | Handler | Who |
| --- | --- | --- |
| `POST /orders` | `createOrder` | public |
| `GET /orders/{number}` | `getOrder` | public, with header `X-Order-Token` |
| `GET /staff/orders/{number}` | `getOrder` | staff (authorizer) |
| `PATCH /staff/orders/{number}/status` | `updateStatus` | staff (authorizer) |

- `createOrder` returns `201` with the order number, the order, its timeline
  and a **tracking token, shown once**. Only its SHA-256 hash is stored. An
  `Idempotency-Key` header makes retries safe (the replay returns the number,
  not the token).
- Markup and deposit come from `store/config.json`; prices are worked out from
  the catalogue. Anything the browser sends for markup, deposit or totals is
  ignored. Jewelry lines are accepted and listed as `unpriced` until a maker
  quotes. Every response says prices are estimates.
- `getOrder` gives the same `404` for an unknown number and a wrong token, so
  sequential order numbers can't be used to probe for orders.
- `updateStatus` follows `TRANSITIONS` in `store/lib/order.mjs` (apparel
  cannot skip pattern, toile and fitting), appends a timestamped history entry
  and uses optimistic locking (`expectedVersion`, or up to three automatic
  retries without it).

### Limits

Request body 64 KB (status updates 4 KB); 100 lines; qty 1 to 99; ids up to 40
characters from `[A-Za-z0-9_.-]`; 20 options per line; 80 measurements, each
a positive number up to 1000; name 120, email 200, phone 40, notes 2000,
status note 500 characters. An email or a phone number is required. Unknown
body fields are dropped, and `__proto__`/`constructor`/`prototype` keys are
refused. Over-limit requests get `400` (with a `problems` list), `413` or
`415`; nothing is silently truncated except by `buildOrder()`'s own clipping.
Errors never echo internals; logs carry the order number and counts, not
names, emails or measurements.

## Deploy notes (API Gateway + Lambda + DynamoDB)

These are notes for whoever deploys it; account IDs, ARNs, domains and the
allowed origins are set outside the repository.

1. **DynamoDB.** One table (for example `pw-orders`), on-demand capacity,
   partition key `pk` (String), no sort key, TTL on attribute `ttl`,
   point-in-time recovery and encryption at rest on. Item types are in the
   comment above `DynamoDbStore` in `store.mjs`: `ORDER#<number>`,
   `COUNTER#<YYYYMMDD>` (atomic `ADD`), `IDEM#<hash>` (24 h TTL). An optional
   GSI (`gsi1pk` = `STATUS#<status>`, `gsi1sk` = `createdAt`) is written on
   every order for a future staff queue.
2. **Lambda.** Node 20, arm64, 256 MB, 10 s timeout. Bundle `store/api/`,
   `store/lib/`, `store/config.json` and `store/data/catalog.json` (run
   `node store/build.mjs` first) with a small entry file that builds the store
   from the SDK v3 already in the runtime:

   ```js
   // index.mjs (deploy wrapper, kept outside this folder)
   import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
   import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
   import { configure, loadDefaults } from './store/api/orders.mjs';
   import { DynamoDbStore } from './store/api/store.mjs';

   const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
   const doc = {
     get: (p) => ddb.send(new GetCommand(p)),
     put: (p) => ddb.send(new PutCommand(p)),
     update: (p) => ddb.send(new UpdateCommand(p)),
     transactWrite: (p) => ddb.send(new TransactWriteCommand(p)),
   };
   const { config, catalog } = await loadDefaults();
   const h = configure({
     store: new DynamoDbStore({ tableName: process.env.PW_TABLE, doc }),
     config, catalog,
     allowedOrigins: (process.env.PW_ALLOWED_ORIGINS || '').split(',').filter(Boolean),
     log: (level, message, fields) => console.log(JSON.stringify({ level, message, ...fields })),
   });
   export const createOrder = h.createOrder;
   export const getOrder = h.getOrder;
   export const updateStatus = h.updateStatus;
   ```

   Without `configure()`, the exported handlers answer `503` unless
   `PW_STORE=memory` (local development only: each instance would keep its own
   orders). Do not enable a Lambda function URL: it would bypass the
   authorizer. The Lambda's staff check (`makeIsStaff` in `orders.mjs`) needs
   a staff claim as well as an authorizer: the `staff` Cognito group or the
   `pw/staff` scope (set others with `PW_STAFF_GROUP` / `PW_STAFF_SCOPE`), an
   IAM principal listed in `PW_STAFF_IAM_ARNS`, or a Lambda-authorizer context
   `{ staff: true }`. Any other signed-in caller is treated as a client and
   needs the order token.
3. **API Gateway (HTTP API).** Routes as in the table above, payload format
   2.0. Attach a **JWT authorizer** (for example a Cognito user pool, with a
   scope or group that only staff hold) to the two `/staff/...` routes only.
   **Required:** route throttling on `POST /orders` (for example 5 requests
   per second, burst 10) and an AWS WAF rate rule per IP in front of it.
   The handler also caps each source IP at 20 orders per UTC day
   (`DAILY_ORDERS_PER_CALLER`, counted in the table as `RATE#<day>#<hash>`,
   no raw IPs stored), before an order number is used, because the day's
   number space is 9,999 orders and an anonymous client could otherwise
   fill it.
4. **IAM, least privilege.** One execution role per function, or one shared
   role scoped to the table:
   - `createOrder`: `dynamodb:UpdateItem` (order counter and per-IP rate counter), `dynamodb:PutItem`
     (inside the transaction), `dynamodb:GetItem` (idempotency lookup);
     the transaction itself needs no extra action.
   - `getOrder`: `dynamodb:GetItem` only.
   - `updateStatus`: `dynamodb:GetItem`, `dynamodb:PutItem`.
   - Resource: the table ARN only (no `*`). Add `dynamodb:LeadingKeys`
     conditions if you split roles (`ORDER#*`, `COUNTER#*`, `IDEM#*`).
   - Plus the basic CloudWatch Logs policy. No other services.
5. **CORS.** Prefer the API Gateway CORS settings: allow only the store's
   exact origin(s), methods `GET, POST, PATCH, OPTIONS`, headers
   `content-type, authorization, x-order-token, idempotency-key`, no
   credentials. The handlers also answer `OPTIONS` and set CORS headers for
   origins listed in `PW_ALLOWED_ORIGINS` (comma-separated, exact match); an
   origin not on the list gets no CORS headers.
6. **Logs and data.** Log retention 30 days. Orders hold names, contact
   details and body measurements: keep the table private, don't export it to
   analytics, and update `store/privacy.html` before the API goes live
   (today it says data stays in the browser until the visitor sends an order).

## Tests

```sh
node --test store/api/orders.test.mjs
```

The tests run the handlers against `MemoryStore` and against `DynamoDbStore`
with a fake document client, using the real `store/data/catalog.json` (run
`node store/build.mjs` if it is missing).
