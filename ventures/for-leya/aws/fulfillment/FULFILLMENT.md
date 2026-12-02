# Fulfilment: from a paid order to vendors, without ever selling at a loss

A paid outfit is a jewellery set, a dress, matching shoes, and a matching coat, gloves, hat and socks for the cold. It is one customer order that splits into one **production chain per maker type**:

| chain | steps | lines |
|---|---|---|
| jewelry | cast → set (if stones) → plate (if vermeil/plated) → finish → ship | every jewellery piece |
| dress | make → ship | dresses |
| shoes | make → ship | shoes |
| coat | make → ship | coats |
| knitwear | make → ship | hats, gloves, socks |

This module lives under `aws/`, which the public site never serves. It is pure logic with injected I/O; `node --test fulfillment.test.mjs` exercises it.

## The seam with the store
When an order is paid, the store POSTs an **`order.paid` event** to the fulfilment endpoint:

```
POST /fulfilment/events
x-pw-signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
{ "schema": 1, "event": "order.paid", "eventId": "...", "orderNumber": "PW-20261201-0001",
  "paidAt": "...", "currency": "USD", "amountPaid": 1208.00, "cardFees": 35.33,
  "ship": { "country": "US", "region": "CA" },
  "lines": [ { "lineId": "L1", "kind": "jewelry", "id": "s00-ring-statement", "qty": 1,
               "metal": "vermeil_14k", "stones": true, "size": "6",
               "breakdown": { "metal_cost": 7.0, "casting": 12.8, "finishing": 8, "setting": 9.5,
                              "stones_cost": 0.6, "plating": 20.1, "findings": 0, "packaging": 0.17,
                              "shipping": 1.4, "subtotal": 59.57 } },
             { "lineId": "L2", "kind": "apparel", "category": "dress", "id": "...", "qty": 1,
               "breakdown": { "subtotal": 180.0, "shipping": 9.0 } } ] }
```
- **The signing key lives only in the owner's runtime configuration** (a Lambda environment or secret store), never in the repository. Keys under 32 characters are rejected.
- Timestamps outside ±5 minutes are rejected (replay protection). The signature check is constant-time, and bodies are capped at 256 KB.
- The endpoint is idempotent on `orderNumber`: a resent event returns `200 duplicate`.
- The event carries no customer address or name, only the order number. The ship step asks the store for the address when it buys the label.

## How a step gets done (`lib/machine.mjs`)
1. **Request quotes.** An RFQ goes to up to 4 candidate vendors for the step, taken from `vendors.yaml` in priority order. API vendors are called directly; email vendors get a templated email from the owner's agent inbox.
2. **Choose a quote** (`lib/route.mjs`). A quote is usable only if all of these hold:
   - it is for this step and not expired;
   - it is within the step's budget from the cost model, plus 15%;
   - committing it keeps the whole order's money: amount paid − card fees − (committed costs + this quote + remaining budgets) ≥ the minimum margin (0 for at-cost orders).

   Among usable quotes it picks the cheapest, then the fastest, then the higher-ranked vendor. **No usable quote means nothing is committed.**
3. **Order and follow up.**
   - **Purchase order:** chased after 24 h and 48 h.
   - **Silent vendor:** if it never acknowledges, it is dropped and the step falls back to the next vendors.
   - **Unanswered RFQs:** chased at 24, 48 and 72 h, then the step falls back to vendors not yet asked.
   - **Accepted jobs:** progress is polled every 72 h.
4. **Escalate to the owner** when no vendor is left, when every quote would break the budget or margin guard, or on a vendor dispute. Escalation never auto-commits.
5. Every transition is logged on the job (time, action, vendor) for the admin portal. The order shows `needs_owner`, `in_progress` or `fulfilled`.

## Still to build (after `MANUFACTURING.md` lands)
- **Vendor adapters**, one per vendor in `vendors.yaml`: `sendRfq`, `sendPo`, `chase`, `checkProgress`, `poll`.
  - API vendors: REST calls with keys from runtime config.
  - Email vendors: RFQ/PO templates sent from the agent inbox, with replies parsed into the `{quotes, acks, done, failed}` inbox shape. Parsing is conservative: anything ambiguous escalates.
- **Storage:** DynamoDB (`putPlanIfAbsent` as a conditional put) and a scheduled tick (EventBridge, every 15 min).
- **Production packet per jewellery order:** the STL at the ordered size and metal, the stone list and setting notes.
- **Owner's decisions:** vendor accounts and payment methods, the signing key, and turning on the scheduled tick. That last one is unattended automation that spends money, so it needs the owner's explicit approval.
