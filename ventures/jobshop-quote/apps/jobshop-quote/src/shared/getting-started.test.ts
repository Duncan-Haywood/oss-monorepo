import { describe, expect, it } from "vitest";
import {
  type GettingStartedInput,
  type GettingStartedQuote,
  gettingStarted,
} from "./getting-started";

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

const quote = (status: GettingStartedQuote["status"], n = 1001, rev = 1): GettingStartedQuote => ({
  id: `q${n}-${rev}`,
  quoteNumber: n,
  revNumber: rev,
  status,
});

const byKey = (g: ReturnType<typeof gettingStarted>) =>
  Object.fromEntries(g.steps.map((s) => [s.key, s]));

describe("getting started", () => {
  it("starts at the rate card, naming what is missing, with four required steps", () => {
    const g = gettingStarted(empty);
    expect(g).toMatchObject({ requiredDone: 0, requiredTotal: 4, complete: false });
    expect(g.steps.map((s) => s.key)).toEqual([
      "rate-card",
      "rfq",
      "quote",
      "send",
      "outcome",
      "team",
      "quickbooks",
    ]);
    const s = byKey(g);
    expect(s["rate-card"]?.detail).toContain("a machine with its hourly rate and a material");
    expect(s["rate-card"]?.target).toEqual({ page: "rate-card" });
    expect(s.rfq?.target).toEqual({ page: "rfqs" });
    expect(s.quote?.target).toEqual({ page: "rfqs" });
    expect(g.steps.filter((x) => x.optional).map((x) => x.key)).toEqual([
      "outcome",
      "team",
      "quickbooks",
    ]);
  });

  it("needs both a machine and a material; finishes are not required", () => {
    const onlyMachine = byKey(gettingStarted({ ...empty, machineCount: 2 }))["rate-card"];
    expect(onlyMachine?.done).toBe(false);
    expect(onlyMachine?.detail).toMatch(/^Add a material with its price:/);
    const both = byKey(gettingStarted({ ...empty, machineCount: 2, materialCount: 1 }))[
      "rate-card"
    ];
    expect(both).toMatchObject({ done: true, target: null });
    expect(both?.detail).toBe("2 machines, 1 material and 0 finishes on the card.");
  });

  it("says the sample RFQ does not count while it is the only one", () => {
    const s = byKey(gettingStarted({ ...empty, hasSample: true }));
    expect(s.rfq?.done).toBe(false);
    expect(s.rfq?.detail).toContain("The sample RFQ does not count");
  });

  it("points the quote step at the newest unquoted RFQ, then the first one", () => {
    const firstRfq = { id: "r1", title: "Brackets for Acme" };
    const unquotedRfq = { id: "r2", title: "Spacers" };
    expect(byKey(gettingStarted({ ...empty, firstRfq, unquotedRfq })).quote?.target).toEqual({
      page: "rfq",
      rfqId: "r2",
    });
    expect(byKey(gettingStarted({ ...empty, firstRfq })).quote?.target).toEqual({
      page: "rfq",
      rfqId: "r1",
    });
    expect(byKey(gettingStarted({ ...empty, firstRfq })).rfq?.detail).toBe(
      "Brackets for Acme is in.",
    );
  });

  it("sends the send step to the draft and the outcome step to the quote awaiting an answer", () => {
    const draft = quote("draft", 1002);
    const s = byKey(gettingStarted({ ...empty, firstQuote: draft, draftQuote: draft }));
    expect(s.quote).toMatchObject({ done: true, detail: "Q-1002 is started." });
    expect(s.send?.target).toEqual({ page: "quote", quoteId: draft.id });

    const sent = quote("sent", 1003, 2);
    const o = byKey(
      gettingStarted({ ...empty, firstQuote: sent, firstSent: sent, awaiting: sent }),
    );
    expect(o.send).toMatchObject({ done: true, detail: "Q-1003 Rev 2 is sent." });
    expect(o.outcome?.target).toEqual({ page: "quote", quoteId: sent.id });
  });

  it("is complete once a real quote has left the shop, whatever the optional steps say", () => {
    const sent = quote("sent");
    const g = gettingStarted({
      ...empty,
      machineCount: 1,
      materialCount: 1,
      firstRfq: { id: "r1", title: "RFQ" },
      firstQuote: sent,
      firstSent: sent,
      awaiting: sent,
    });
    expect(g).toMatchObject({ requiredDone: 4, requiredTotal: 4, complete: true });
    expect(byKey(g).outcome?.done).toBe(false);
  });

  it("marks the outcome with its status and the team done by a member or a pending invitation", () => {
    const won = quote("won");
    expect(byKey(gettingStarted({ ...empty, firstDecided: won })).outcome?.detail).toBe(
      "Q-1001 is marked won; the win rate counts it.",
    );
    expect(byKey(gettingStarted({ ...empty, memberCount: 3 })).team).toMatchObject({
      done: true,
      detail: "3 people in the shop.",
    });
    expect(byKey(gettingStarted({ ...empty, pendingInvitationCount: 1 })).team).toMatchObject({
      done: true,
      detail: "1 invitation waiting to be accepted.",
    });
  });

  it("leaves QuickBooks out where this server cannot connect it", () => {
    const g = gettingStarted({ ...empty, quickbooks: "unavailable" });
    expect(g.steps.map((s) => s.key)).not.toContain("quickbooks");
    expect(byKey(gettingStarted({ ...empty, quickbooks: "connected" })).quickbooks?.done).toBe(
      true,
    );
  });
});
