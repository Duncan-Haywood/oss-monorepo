import assert from "node:assert/strict";
import test from "node:test";
import { formatStripeCurrency, simulateStripeConnectPayout } from "../src/lib/stripe-connect.ts";

test("simulateStripeConnectPayout splits net profit 30/70 after Stripe fees", () => {
  const result = simulateStripeConnectPayout({
    retailPrice: 85,
    fulfillmentCost: 28,
    monthlyOrders: 42,
  });

  assert.ok(result.perOrder.artistTransfer > 0);
  assert.ok(result.perOrder.platformRetained > result.perOrder.artistTransfer);
  assert.equal(result.monthly.artistTransfers, result.perOrder.artistTransfer * 42);
  assert.ok(result.readiness.testModeReady);
  assert.equal(formatStripeCurrency(12.5), "$12.50");
});

test("simulateStripeConnectPayout flags negative economics", () => {
  const result = simulateStripeConnectPayout({
    retailPrice: 40,
    fulfillmentCost: 38,
    monthlyOrders: 5,
  });

  assert.ok(result.readiness.blockers.length > 0);
  assert.equal(result.readiness.testModeReady, false);
});

// Quality re-audit 2026-12-01: dropping the $0.30 fixed fee survived the
// suite. By hand: 45 x 2.9% + 0.30 = 1.605 -> 1.61; net 45 - 1.61 - 18 - 0.35
// = 25.04; artist 30% = 7.51, platform 70% = 17.53.
test("simulateStripeConnectPayout matches a hand-computed $45 order", () => {
  const { perOrder } = simulateStripeConnectPayout({ retailPrice: 45, fulfillmentCost: 18, monthlyOrders: 1 });
  assert.equal(perOrder.stripeProcessingFee, 1.61);
  assert.equal(perOrder.netProfit, 25.04);
  assert.equal(perOrder.artistTransfer, 7.51);
  assert.equal(perOrder.platformRetained, 17.53);
});
