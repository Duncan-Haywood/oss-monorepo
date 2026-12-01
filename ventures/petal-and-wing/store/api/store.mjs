// Order storage for the order-intake API (store/api/orders.mjs).
//
// The handlers talk to a StoreAdapter, never to a database directly, so the
// same handler code runs against MemoryStore in tests and DynamoDbStore in AWS.
// No dependencies: this file imports nothing, and DynamoDbStore takes a
// document-client-shaped object from the deployer instead of importing the
// AWS SDK.
//
// ---------------------------------------------------------------------------
// StoreAdapter interface (every method async):
//
//   nextCounter(day)                       -> integer >= 1
//       Atomically increments and returns the order counter for `day`
//       ('YYYYMMDD', UTC). Two concurrent calls never get the same value.
//
//   createOrder(record, {idempotencyKey})  -> record
//       Writes a new order record. Throws ConflictError when an order with
//       record.order.number already exists, or when idempotencyKey (a hex
//       digest the handler computes) was already used. Both writes happen
//       together or not at all.
//
//   findByIdempotencyKey(idempotencyKey)  -> order number | null
//
//   countRequest(bucket, day)              -> integer >= 1   (optional)
//       Atomically increments and returns a per-caller request count for
//       `day`. `bucket` is a hex digest (the handler hashes the caller's IP),
//       so no raw address is stored. Used to rate-limit POST /orders before
//       an order number is spent.
//
//   getOrder(number)                       -> record | null
//
//   updateOrder(number, record, expectedVersion) -> record
//       Replaces the record when the stored version equals expectedVersion;
//       the stored record gets version expectedVersion + 1. Throws
//       ConflictError on a version mismatch, NotFoundError when missing.
//
// A record is {order, tokenHash, version, createdAt, updatedAt}:
//   order      the validated order from store/lib/order.mjs buildOrder()
//   tokenHash  sha-256 hex of the client's tracking token (never the token)
//   version    integer, 1 on create, +1 per update (optimistic locking)
// ---------------------------------------------------------------------------

export class ConflictError extends Error {
  constructor(message = 'conflict') { super(message); this.name = 'ConflictError'; }
}

export class NotFoundError extends Error {
  constructor(message = 'not found') { super(message); this.name = 'NotFoundError'; }
}

const DAY_RE = /^\d{8}$/;
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

function checkDay(day) {
  if (!DAY_RE.test(String(day))) throw new Error(`day must be YYYYMMDD, got ${JSON.stringify(day)}`);
}

function checkBucket(bucket) {
  if (!/^[0-9a-f]{16,64}$/.test(String(bucket))) throw new Error('bucket must be a hex digest');
}

/**
 * In-memory adapter for tests and local development. Data lives only as long
 * as the process; never use it behind a deployed Lambda (each instance would
 * keep its own counters and orders).
 */
export class MemoryStore {
  constructor() {
    this.counters = new Map();
    this.orders = new Map();
    this.idem = new Map();
  }

  async nextCounter(day) {
    checkDay(day);
    const n = (this.counters.get(day) || 0) + 1;
    this.counters.set(day, n);
    return n;
  }

  async createOrder(record, { idempotencyKey = null } = {}) {
    const number = record && record.order && record.order.number;
    if (!number) throw new Error('record.order.number is required');
    if (this.orders.has(number)) throw new ConflictError(`order ${number} exists`);
    if (idempotencyKey && this.idem.has(idempotencyKey)) throw new ConflictError('idempotency key used');
    const stored = { ...clone(record), version: 1 };
    this.orders.set(number, stored);
    if (idempotencyKey) this.idem.set(idempotencyKey, number);
    return clone(stored);
  }

  async findByIdempotencyKey(key) {
    return this.idem.get(key) || null;
  }

  async countRequest(bucket, day) {
    checkDay(day);
    checkBucket(bucket);
    this.rates = this.rates || new Map();
    const k = `${day}#${bucket}`;
    const n = (this.rates.get(k) || 0) + 1;
    this.rates.set(k, n);
    return n;
  }

  async getOrder(number) {
    return clone(this.orders.get(number) || null);
  }

  async updateOrder(number, record, expectedVersion) {
    const cur = this.orders.get(number);
    if (!cur) throw new NotFoundError(`order ${number} not found`);
    if (cur.version !== expectedVersion) throw new ConflictError(`version is ${cur.version}, expected ${expectedVersion}`);
    const stored = { ...clone(record), version: expectedVersion + 1 };
    this.orders.set(number, stored);
    return clone(stored);
  }
}

/**
 * DynamoDB adapter (single table). Not wired to the AWS SDK: pass `doc`, an
 * object with four async methods shaped like the SDK v3 DynamoDBDocumentClient
 * commands, which the deploy wrapper builds from the SDK bundled in the
 * Lambda runtime (see store/api/README.md):
 *
 *   doc.get({TableName, Key})                -> {Item?}
 *   doc.update({TableName, Key, UpdateExpression, ConditionExpression?,
 *               ExpressionAttributeNames?, ExpressionAttributeValues?,
 *               ReturnValues})               -> {Attributes?}
 *   doc.put({TableName, Item, ConditionExpression?, ...}) -> {}
 *   doc.transactWrite({TransactItems})      -> {}
 *
 * A failed condition must reject with an error whose `name` is
 * 'ConditionalCheckFailedException' or 'TransactionCanceledException'
 * (what the SDK throws); this adapter maps those to ConflictError.
 *
 * Table design (one table, on-demand capacity, partition key `pk` string,
 * no sort key, TTL attribute `ttl`, point-in-time recovery on):
 *
 *   pk = ORDER#<PW-YYYYMMDD-NNNN>
 *        order (map), tokenHash (S), version (N), status (S),
 *        createdAt (S), updatedAt (S)
 *        Optional GSI for a staff queue (not used by these handlers yet):
 *        gsi1pk = STATUS#<status>, gsi1sk = createdAt.
 *   pk = COUNTER#<YYYYMMDD>
 *        n (N), incremented with UpdateItem ADD; ttl = day + 7 days.
 *   pk = IDEM#<sha-256 hex of the client's Idempotency-Key>
 *        number (S); ttl = 24 hours after create.
 *
 * Orders are capped at 64 KB of request body by the handler, well inside
 * DynamoDB's 400 KB item limit.
 */
export class DynamoDbStore {
  constructor({ tableName, doc, now = () => Date.now() } = {}) {
    if (!tableName) throw new Error('DynamoDbStore needs tableName');
    if (!doc) throw new Error('DynamoDbStore needs a document client (doc)');
    this.table = tableName;
    this.doc = doc;
    this.now = now;
  }

  static isConditionFailure(err) {
    const n = err && err.name;
    return n === 'ConditionalCheckFailedException' || n === 'TransactionCanceledException';
  }

  async nextCounter(day) {
    checkDay(day);
    const y = +day.slice(0, 4), m = +day.slice(4, 6), d = +day.slice(6, 8);
    const ttl = Math.floor(Date.UTC(y, m - 1, d) / 1000) + 8 * 86400;
    const res = await this.doc.update({
      TableName: this.table,
      Key: { pk: `COUNTER#${day}` },
      UpdateExpression: 'ADD #n :one SET #ttl = if_not_exists(#ttl, :ttl)',
      ExpressionAttributeNames: { '#n': 'n', '#ttl': 'ttl' },
      ExpressionAttributeValues: { ':one': 1, ':ttl': ttl },
      ReturnValues: 'UPDATED_NEW',
    });
    const n = Number(res && res.Attributes && res.Attributes.n);
    if (!Number.isInteger(n) || n < 1) throw new Error('counter update returned no value');
    return n;
  }

  async countRequest(bucket, day) {
    checkDay(day);
    checkBucket(bucket);
    const y = +day.slice(0, 4), m = +day.slice(4, 6), d = +day.slice(6, 8);
    const ttl = Math.floor(Date.UTC(y, m - 1, d) / 1000) + 2 * 86400;
    const res = await this.doc.update({
      TableName: this.table,
      Key: { pk: `RATE#${day}#${bucket}` },
      UpdateExpression: 'ADD #n :one SET #ttl = if_not_exists(#ttl, :ttl)',
      ExpressionAttributeNames: { '#n': 'n', '#ttl': 'ttl' },
      ExpressionAttributeValues: { ':one': 1, ':ttl': ttl },
      ReturnValues: 'UPDATED_NEW',
    });
    const n = Number(res && res.Attributes && res.Attributes.n);
    if (!Number.isInteger(n) || n < 1) throw new Error('rate update returned no value');
    return n;
  }

  orderItem(record, version) {
    return {
      pk: `ORDER#${record.order.number}`,
      order: record.order,
      tokenHash: record.tokenHash,
      version,
      status: record.order.status,
      gsi1pk: `STATUS#${record.order.status}`,
      gsi1sk: record.order.createdAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  static fromItem(item) {
    if (!item) return null;
    return {
      order: item.order,
      tokenHash: item.tokenHash,
      version: Number(item.version),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  async createOrder(record, { idempotencyKey = null } = {}) {
    const items = [{
      Put: {
        TableName: this.table,
        Item: this.orderItem(record, 1),
        ConditionExpression: 'attribute_not_exists(pk)',
      },
    }];
    if (idempotencyKey) {
      items.push({
        Put: {
          TableName: this.table,
          Item: { pk: `IDEM#${idempotencyKey}`, number: record.order.number, ttl: Math.floor(this.now() / 1000) + 86400 },
          ConditionExpression: 'attribute_not_exists(pk)',
        },
      });
    }
    try {
      await this.doc.transactWrite({ TransactItems: items });
    } catch (err) {
      if (DynamoDbStore.isConditionFailure(err)) throw new ConflictError('order or idempotency key exists');
      throw err;
    }
    return { ...record, version: 1 };
  }

  async findByIdempotencyKey(key) {
    const res = await this.doc.get({ TableName: this.table, Key: { pk: `IDEM#${key}` } });
    const item = res && res.Item;
    if (!item) return null;
    // An expired item can linger until DynamoDB's TTL sweep removes it.
    if (item.ttl && item.ttl * 1000 < this.now()) return null;
    return item.number || null;
  }

  async getOrder(number) {
    const res = await this.doc.get({ TableName: this.table, Key: { pk: `ORDER#${number}` } });
    return DynamoDbStore.fromItem(res && res.Item);
  }

  async updateOrder(number, record, expectedVersion) {
    try {
      await this.doc.put({
        TableName: this.table,
        Item: this.orderItem(record, expectedVersion + 1),
        ConditionExpression: 'attribute_exists(pk) AND #v = :expected',
        ExpressionAttributeNames: { '#v': 'version' },
        ExpressionAttributeValues: { ':expected': expectedVersion },
      });
    } catch (err) {
      if (DynamoDbStore.isConditionFailure(err)) {
        const cur = await this.getOrder(number);
        if (!cur) throw new NotFoundError(`order ${number} not found`);
        throw new ConflictError(`version is ${cur.version}, expected ${expectedVersion}`);
      }
      throw err;
    }
    return { ...record, version: expectedVersion + 1 };
  }
}
