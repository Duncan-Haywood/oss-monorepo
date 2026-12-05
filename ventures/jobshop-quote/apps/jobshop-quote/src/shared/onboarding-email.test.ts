import { describe, expect, it } from "vitest";
import { type GettingStartedInput, gettingStarted } from "./getting-started";
import { firstSendEmail, noRfqEmail, targetPath } from "./onboarding-email";

const empty: GettingStartedInput = {
  machineCount: 0,
  materialCount: 0,
  finishingCount: 0,
  hasSample: false,
  firstRfq: null,
  unquotedRfq: null,
  firstQuote: null,
  draftQuote: null,
  firstSent: null,
  awaiting: null,
  firstDecided: null,
  memberCount: 1,
  pendingInvitationCount: 0,
  quickbooks: "available",
};
const opts = {
  appUrl: "https://app.example/",
  orgId: "org_1",
  shopName: "Acme\r\nBcc: x@evil.example Machining",
  daysSinceCreated: 4.7,
};
const rfq = { id: "rfq 1", title: "Brackets" };
const draft = { id: "q1", quoteNumber: 1001, revNumber: 1, status: "draft" as const };

describe("no-RFQ reminder", () => {
  it("is sent while there is no real RFQ, with the rate card first when it is empty", () => {
    const m = noRfqEmail(gettingStarted(empty), { ...opts, hasSample: false });
    expect(m).not.toBeNull();
    // A shop name never breaks the subject onto a second header line.
    expect(m?.subject).not.toMatch(/[\r\n]/);
    expect(m?.subject).toContain("Bring your first RFQ");
    expect(m?.text).toContain("4 days ago");
    expect(m?.text).toContain("Before you price it: Add a machine");
    expect(m?.text).toContain("https://app.example/app/org_1/rate-card");
    expect(m?.text).toContain("https://app.example/app/org_1/rfqs");
    expect(m?.text).toContain("Open the sample RFQ");
    expect(m?.text).toContain("at most one more");
  });

  it("names the sample as not counting once it is open, and skips a done rate card", () => {
    const gs = gettingStarted({ ...empty, machineCount: 2, materialCount: 1, hasSample: true });
    const m = noRfqEmail(gs, { ...opts, hasSample: true });
    expect(m?.text).not.toContain("Before you price it");
    expect(m?.text).toContain("sample RFQ is still there");
  });

  it("is not sent once a real RFQ is in", () => {
    const gs = gettingStarted({ ...empty, firstRfq: rfq, unquotedRfq: rfq });
    expect(noRfqEmail(gs, { ...opts, hasSample: false })).toBeNull();
  });
});

describe("first-send reminder", () => {
  it("is not sent with no real RFQ, after a send, or when complete", () => {
    expect(firstSendEmail(gettingStarted(empty), opts)).toBeNull();
    const sent = { ...draft, status: "sent" as const };
    const gs = gettingStarted({
      ...empty,
      machineCount: 1,
      materialCount: 1,
      firstRfq: rfq,
      firstQuote: sent,
      firstSent: sent,
      awaiting: sent,
    });
    expect(firstSendEmail(gs, opts)).toBeNull();
  });

  it("names what is done and links the next step: the RFQ to price", () => {
    const gs = gettingStarted({
      ...empty,
      machineCount: 1,
      materialCount: 1,
      firstRfq: rfq,
      unquotedRfq: rfq,
    });
    const m = firstSendEmail(gs, { ...opts, daysSinceCreated: 1.2 });
    expect(m?.text).toContain("a day ago");
    expect(m?.text).toContain("Done so far (2 of 4)");
    expect(m?.text).toContain("Next: Price it into a quote.");
    expect(m?.text).toContain("https://app.example/app/org_1/rfqs/rfq%201");
    expect(m?.text).toContain("last getting-started reminder");
    expect(m?.text).not.toContain("Mark sent");
  });

  it("points a draft quote at the quote, with the mark-sent note", () => {
    const gs = gettingStarted({
      ...empty,
      machineCount: 1,
      materialCount: 1,
      firstRfq: rfq,
      firstQuote: draft,
      draftQuote: draft,
    });
    const m = firstSendEmail(gs, opts);
    expect(m?.text).toContain("Next: Send it to the customer.");
    expect(m?.text).toContain("https://app.example/app/org_1/quotes/q1");
    expect(m?.text).toContain('"Mark sent"');
  });

  it("a rate card still missing comes before the quote", () => {
    const gs = gettingStarted({ ...empty, firstRfq: rfq, unquotedRfq: rfq });
    expect(firstSendEmail(gs, opts)?.text).toContain("Next: Set up your rate card.");
  });
});

describe("targetPath", () => {
  it("maps every checklist page under /app/<org>", () => {
    expect(targetPath("o/1", null)).toBe("/app/o%2F1");
    expect(targetPath("o", { page: "team" })).toBe("/app/o/team");
    expect(targetPath("o", { page: "quote", quoteId: "q" })).toBe("/app/o/quotes/q");
  });
});
