import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CHECKOUT_TOKEN_KEY } from "./checkout-token.ts";
import { PromoCodeError, WebhookSignatureError } from "./crypto.ts";
import { createBillingProvider } from "./factory.ts";
import {
  FAKE_SIGNATURE_HEADER,
  fakeWebhookRequest,
  SignedFakeBillingProvider,
  signFakeWebhook,
} from "./fake.ts";
import { PaddleBillingProvider } from "./paddle.ts";

const URL_ = "https://app.test/api/billing/webhook";

describe("SignedFakeBillingProvider", () => {
  it("verifies signatures and normalizes like Paddle (token only, no orgId)", async () => {
    const fake = new SignedFakeBillingProvider();
    const ev = await fake.parseWebhook(
      await fakeWebhookRequest(URL_, {
        providerEventId: "evt_1",
        type: "subscription.created",
        occurredAt: "2026-11-24T00:00:00Z",
        customData: { [CHECKOUT_TOKEN_KEY]: "pco_x.sig", orgId: "org_victim" },
        subscription: {
          planKey: "starter",
          status: "active",
          providerCustomerId: "ctm_1",
          providerSubscriptionId: "sub_1",
          currentPeriodStart: "2026-11-24T00:00:00Z",
        },
      }),
    );
    assert.equal(ev.checkoutToken, "pco_x.sig");
    assert.equal(ev.providerSubscriptionId, "sub_1");
    assert.deepEqual(ev.occurredAt, new Date("2026-11-24T00:00:00Z"));
    assert.equal(ev.subscription?.cancelAtPeriodEnd, false);
    assert.equal(ev.subscription?.currentPeriodEnd, null);
    assert.ok(!("orgId" in ev));
  });

  it("rejects missing, wrong-secret and tampered signatures", async () => {
    const fake = new SignedFakeBillingProvider("s3cret");
    const body = JSON.stringify({ providerEventId: "e" });
    await assert.rejects(fake.parseWebhook(new Request(URL_, { method: "POST", body })), /Missing/);
    await assert.rejects(
      fake.parseWebhook(await fakeWebhookRequest(URL_, { providerEventId: "e" })),
      WebhookSignatureError,
    );
    const sig = await signFakeWebhook(body, "s3cret");
    await assert.rejects(
      fake.parseWebhook(
        new Request(URL_, {
          method: "POST",
          body: body.replace("e", "f"),
          headers: { [FAKE_SIGNATURE_HEADER]: sig },
        }),
      ),
      WebhookSignatureError,
    );
  });

  it("checkout and portal return local URLs; unknown promo codes are rejected", async () => {
    const fake = new SignedFakeBillingProvider({ promoCodes: ["launch"] });
    const base = { checkoutToken: "t", customerEmail: "a@b.c", cancelUrl: "c" };
    assert.deepEqual(
      await fake.createCheckout({
        ...base,
        planKey: "pro:annual",
        successUrl: "/ok?x=1",
        promoCode: "LAUNCH",
      }),
      { url: "/ok?x=1&fake_checkout=pro%3Aannual&promo=LAUNCH" },
    );
    await assert.rejects(
      fake.createCheckout({ ...base, planKey: "pro", successUrl: "/ok", promoCode: "PILOT50" }),
      PromoCodeError,
    );
    assert.deepEqual(await fake.createPortalSession("ctm", "/billing"), {
      url: "/billing?fake_portal=1",
      cancelUrl: null,
    });
    assert.deepEqual(await fake.createPortalSession("ctm", "/billing", { subscriptionId: "sub" }), {
      url: "/billing?fake_portal=1",
      cancelUrl: "/billing?fake_portal=cancel",
    });
  });
});

describe("createBillingProvider", () => {
  it("selects fake in tests / demo, Paddle when fully configured, else null", () => {
    assert.ok(createBillingProvider({ APP_ENV: "test" }) instanceof SignedFakeBillingProvider);
    assert.ok(
      createBillingProvider({ FAKE_EXTERNALS: "true" }) instanceof SignedFakeBillingProvider,
    );
    const paddle = createBillingProvider({
      BILLING_PROVIDER: "Paddle",
      BILLING_API_KEY: "pdl_sdbx_apikey_x",
      BILLING_WEBHOOK_SECRET: "whsec",
      BILLING_PRICE_IDS: '{"starter":"pri_1"}',
    });
    assert.ok(paddle instanceof PaddleBillingProvider);
    assert.equal(paddle.name, "paddle");
    assert.equal(createBillingProvider({ BILLING_PROVIDER: "paddle", BILLING_API_KEY: "k" }), null);
    assert.equal(createBillingProvider({}), null);
    // A blank webhook secret is no secret: billing stays off rather than accept forged events.
    for (const blank of ["", " ", "\n"]) {
      assert.equal(
        createBillingProvider({
          BILLING_PROVIDER: "paddle",
          BILLING_API_KEY: "pdl_sdbx_apikey_x",
          BILLING_WEBHOOK_SECRET: blank,
        }),
        null,
      );
    }
  });

  it("the fake keeps a configured webhook secret, and the public default only when none is set (redteam 2026-11-29)", async () => {
    const body = {
      providerEventId: "evt_s",
      type: "subscription.updated",
      providerSubscriptionId: "sub_1",
    };
    const custom = createBillingProvider({
      FAKE_EXTERNALS: "true",
      BILLING_WEBHOOK_SECRET: "demo-s3cret",
    });
    assert.ok(custom);
    // Signed with the configured secret: accepted.
    const ev = await custom.parseWebhook(await fakeWebhookRequest(URL_, body, "demo-s3cret"));
    assert.equal(ev.providerSubscriptionId, "sub_1");
    // Signed with the public default constant: refused once a real secret is set.
    await assert.rejects(custom.parseWebhook(await fakeWebhookRequest(URL_, body)));
    // No secret configured: the default constant still works for tests and the demo.
    const dflt = createBillingProvider({ APP_ENV: "test" });
    assert.ok(dflt);
    const ev2 = await dflt.parseWebhook(await fakeWebhookRequest(URL_, body));
    assert.equal(ev2.providerSubscriptionId, "sub_1");
  });
});

describe("SignedFakeBillingProvider boundaries (redteam 2026-11-28)", () => {
  it("chargeUsage takes a positive whole amount: 1 passes, 0 and 1.5 are refused", async () => {
    const fake = new SignedFakeBillingProvider();
    const req = { providerSubscriptionId: "sub_1", planKey: "starter", currency: "USD" };
    const ok = await fake.chargeUsage({ ...req, amountMinor: 1 } as Parameters<
      typeof fake.chargeUsage
    >[0]);
    assert.equal(ok.chargeId, "fake_charge_1");
    for (const amountMinor of [0, 1.5, -2])
      await assert.rejects(
        fake.chargeUsage({ ...req, amountMinor } as Parameters<typeof fake.chargeUsage>[0]),
        /positive whole amount/,
      );
    assert.equal(fake.usageCharges.length, 1);
  });

  it("a checkout token that is not a non-empty string reads as null, like Paddle", async () => {
    const fake = new SignedFakeBillingProvider();
    for (const token of [42, true, ""]) {
      const ev = await fake.parseWebhook(
        await fakeWebhookRequest(URL_, {
          providerEventId: "evt_t",
          customData: { [CHECKOUT_TOKEN_KEY]: token as unknown as string },
        }),
      );
      assert.equal(ev.checkoutToken, null);
    }
  });
});
