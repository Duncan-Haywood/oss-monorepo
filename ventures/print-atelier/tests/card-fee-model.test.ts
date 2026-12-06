import assert from "node:assert/strict";
import test from "node:test";
import { calculateCheckoutTotals, type CheckoutLineItem } from "../src/lib/checkout.ts";
import { calculatePrintEconomics, stripeCardFee } from "../src/lib/marketplace.ts";
import { simulateStripeConnectPayout } from "../src/lib/stripe-connect.ts";

// Quality re-audit 2026-12-01, defect #1: the artist share used a flat 3% in
// marketplace.ts and checkout.ts but 2.9% + $0.30 in stripe-connect.ts, so a
// $45 order ($18 fulfilment, $0.35 AI) paid the artist $7.59 or $7.51.
// By hand: 45 x 2.9% + 0.30 = 1.605 -> 1.61; 45 - 1.61 - 18 - 0.35 = 25.04;
// 30% = 7.512 -> 7.51.

const order = { retailPrice: 45, fulfillmentCost: 18 };

function line(quantity: number, retailPrice = 45, fulfillmentCost = 18): CheckoutLineItem {
  return { artworkSlug: `a-${retailPrice}`, title: "t", artistName: "a", retailPrice, fulfillmentCost, quantity };
}

test("Stripe card fee is 2.9% + $0.30", () => {
  assert.equal(stripeCardFee(45), 1.61);
  assert.equal(stripeCardFee(100), 3.2);
});

test("storefront economics, Stripe Connect and checkout pay the artist the same on one $45 print", () => {
  const economics = calculatePrintEconomics(order);
  assert.equal(economics.paymentFee, 1.61);
  assert.equal(economics.netProfit, 25.04);
  assert.equal(economics.artistShare, 7.51);

  const connect = simulateStripeConnectPayout({ ...order, monthlyOrders: 1 });
  assert.equal(connect.perOrder.artistTransfer, economics.artistShare);
  assert.equal(connect.perOrder.netProfit, economics.netProfit);

  const totals = calculateCheckoutTotals([line(1)], "US");
  assert.equal(totals.artistTransfers, 7.51);
  assert.equal(totals.netProfit, 25.04);
});

test("checkout charges Stripe's $0.30 once per session, not once per print", () => {
  // Two prints in one session: fees 2 x 1.305 + 0.30 = 2.91 on merchandise;
  // net 90 - 2.91 - 36 - 0.70 = 50.39; artist 30% = 15.117 -> ~15.12.
  const totals = calculateCheckoutTotals([line(2)], "US");
  assert.ok(Math.abs(totals.netProfit - 50.39) <= 0.01, `net ${totals.netProfit}`);
  assert.ok(Math.abs(totals.artistTransfers - 15.12) <= 0.01, `artist ${totals.artistTransfers}`);
});

test("an empty cart charges no card fee", () => {
  assert.equal(calculateCheckoutTotals([], "US").stripeProcessingFee, 0);
});
