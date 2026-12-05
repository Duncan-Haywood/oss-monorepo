import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCheckoutFunnelMetrics,
  buildCheckoutReadiness,
  buildCheckoutSessionPayload,
  buildFulfillmentRoute,
  buildSampleCheckoutCart,
  calculateCheckoutTotals,
  clampCheckoutQuantity,
  getCheckoutEnvStatus,
  validateCheckoutLineItem,
  updateCheckoutLineQuantity,
} from "../src/lib/checkout.ts";
import { catalogArtworks, defaultListingConsentRecords } from "../src/lib/marketplace.ts";

test("validateCheckoutLineItem allows consent-cleared Live listings with proof", () => {
  const midnight = catalogArtworks.find((art) => art.slug === "midnight-coast");
  assert.ok(midnight);
  const result = validateCheckoutLineItem(midnight, defaultListingConsentRecords);
  assert.equal(result.eligible, true);
  assert.equal(result.blockers.length, 0);
});

test("validateCheckoutLineItem blocks listings missing storefront consent", () => {
  const spring = catalogArtworks.find((art) => art.slug === "spring-bloom");
  assert.ok(spring);
  const result = validateCheckoutLineItem(spring, defaultListingConsentRecords);
  assert.equal(result.eligible, false);
  assert.ok(result.blockers.some((blocker) => blocker.includes("Storefront consent")));
});

test("checkout quantities are bounded and zero removes a line", () => {
  const cart = buildSampleCheckoutCart();
  const slug = cart[0]?.artworkSlug;
  assert.ok(slug);
  assert.equal(clampCheckoutQuantity(3.9), 3);
  assert.equal(clampCheckoutQuantity(99), 10);
  assert.equal(updateCheckoutLineQuantity(cart, slug, 3)[0]?.quantity, 3);
  assert.equal(updateCheckoutLineQuantity(cart, slug, 0).some((item) => item.artworkSlug === slug), false);
});

test("calculateCheckoutTotals includes shipping, tax, and artist split", () => {
  const cart = buildSampleCheckoutCart();
  assert.ok(cart.length > 0);
  const totals = calculateCheckoutTotals(cart, "US");
  assert.ok(totals.subtotal > 0);
  assert.ok(totals.shippingEstimate > 0);
  assert.ok(totals.taxEstimate > 0);
  assert.ok(totals.total > totals.subtotal);
  assert.ok(totals.artistTransfers > 0);
  assert.ok(totals.platformRetained > totals.artistTransfers);
});

test("buildFulfillmentRoute prefers Gelato for EU when credentials configured", () => {
  const cart = buildSampleCheckoutCart();
  const route = buildFulfillmentRoute(cart, "EU", {
    GELATO_API_KEY: "gelato_test",
    GELATO_STORE_ID: "store_1",
    PRINTFUL_API_KEY: "pf_test",
    PRINTFUL_STORE_ID: "pf_store",
  });
  assert.equal(route.partnerId, "gelato");
  assert.ok(route.marginSavingsVsPrintful >= 0);
});

test("buildCheckoutSessionPayload encodes line items and metadata", () => {
  const cart = buildSampleCheckoutCart();
  const payload = buildCheckoutSessionPayload(cart, "US", "https://printatelier.com", {
    PRINTFUL_API_KEY: "pf_test",
    PRINTFUL_STORE_ID: "pf_store",
  });
  assert.ok(payload.sessionId.startsWith("chk_"));
  assert.equal(payload.mode, "payment");
  assert.equal(payload.lineItems.length, cart.length);
  assert.equal(payload.metadata.fulfillmentPartnerId, "printful");
  assert.ok(payload.successUrl.includes("/checkout"));
});

test("getCheckoutEnvStatus requires publishable and secret keys", () => {
  const missing = getCheckoutEnvStatus({});
  assert.equal(missing.readyForTestCheckout, false);
  assert.ok(missing.blockers.length >= 3);

  const ready = getCheckoutEnvStatus({
    STRIPE_SECRET_KEY: "sk_test_abc",
    STRIPE_PUBLISHABLE_KEY: "pk_test_abc",
    STRIPE_WEBHOOK_SECRET: "whsec_abc",
    STRIPE_CONNECT_CLIENT_ID: "ca_abc",
  });
  assert.equal(ready.readyForTestCheckout, true);
});

test("buildCheckoutReadiness surfaces cart and env blockers", () => {
  const cart = buildSampleCheckoutCart();
  const readiness = buildCheckoutReadiness(cart, catalogArtworks, defaultListingConsentRecords, {});
  assert.equal(readiness.cartEligible, true);
  assert.equal(readiness.envReady, false);
  assert.equal(readiness.fulfillmentReady, false);
  assert.ok(readiness.blockers.length > 0);
  assert.ok(readiness.nextActions.length > 0);
});

test("buildCheckoutFunnelMetrics tracks cart-to-session readiness stages", () => {
  const funnel = buildCheckoutFunnelMetrics();
  assert.ok(funnel.eligibleListings > 0);
  assert.equal(funnel.stages.length, 5);
  assert.ok(funnel.overallReadiness >= 0 && funnel.overallReadiness <= 100);
  assert.equal(funnel.checkoutSessionReady, false);
});

test("buildCheckoutFunnelMetrics marks live checkout ready when env and POD configured", () => {
  const funnel = buildCheckoutFunnelMetrics(catalogArtworks, defaultListingConsentRecords, {
    STRIPE_SECRET_KEY: "sk_test_abc",
    STRIPE_PUBLISHABLE_KEY: "pk_test_abc",
    STRIPE_WEBHOOK_SECRET: "whsec_abc",
    STRIPE_CONNECT_CLIENT_ID: "ca_abc",
    PRINTFUL_API_KEY: "pf_test",
    PRINTFUL_STORE_ID: "pf_store",
  });
  assert.equal(funnel.stripeEnvReady, true);
  assert.equal(funnel.fulfillmentReady, true);
  assert.equal(funnel.checkoutSessionReady, true);
  assert.ok(funnel.overallReadiness >= 80);
});

// Quality re-audit 2026-12-01: the earlier test only asserted signs, so taxing
// the subtotal without shipping, or charging the card fee on the subtotal,
// left every test green. Values below are recomputed by hand: tax on
// (subtotal + shipping), Stripe's standard 2.9% + $0.30 on the order total.
test("calculateCheckoutTotals matches a hand-computed order", () => {
  const item = { artworkSlug: "a", title: "t", artistName: "n", retailPrice: 45, fulfillmentCost: 18, quantity: 1 };
  // US: 45 + 6.95 = 51.95; tax 51.95 x 8.25% = 4.29; total 56.24; fee 56.24 x 2.9% + 0.30 = 1.93
  const us = calculateCheckoutTotals([item], "US");
  assert.equal(us.subtotal, 45);
  assert.equal(us.shippingEstimate, 6.95);
  assert.equal(us.taxEstimate, 4.29);
  assert.equal(us.total, 56.24);
  assert.equal(us.stripeProcessingFee, 1.93);
  // EU, two prints: 90 + 9.50 = 99.50; VAT 20% = 19.90; total 119.40; fee 3.4626 + 0.30 = 3.76
  const eu = calculateCheckoutTotals([{ ...item, quantity: 2 }], "EU");
  assert.equal(eu.taxEstimate, 19.9);
  assert.equal(eu.total, 119.4);
  assert.equal(eu.stripeProcessingFee, 3.76);
});
