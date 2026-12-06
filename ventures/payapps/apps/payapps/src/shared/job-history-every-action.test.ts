// Every job history action reads as a sentence, whatever its data holds: no "undefined", "NaN",
// "null" or "[object" leaks into what a contractor sees or exports to CSV. A class guard from the
// 2026-12-01 red-team run, so a new action added without a sentence fails here, not in the history.
import { describe, expect, it } from "vitest";
import { describeJobEvent, JOB_EVENT_ACTIONS, type JobEventData } from "./job-history";

const LEAKS = /undefined|NaN|\bnull\b|\[object/;

describe("describeJobEvent covers every action", () => {
  it("with no data, each action still gives a clean sentence", () => {
    for (const action of JOB_EVENT_ACTIONS) {
      const text = describeJobEvent(action);
      expect(text, action).toBeTruthy();
      expect(text, action).not.toMatch(LEAKS);
    }
  });

  it("with every optional field null, each action still gives a clean sentence", () => {
    // The subject's own number is typed number-or-absent and always set by the event builders;
    // every other field may be null (a cleared date, an unnamed recipient).
    const numbers: Record<string, number> = {
      rfiNumber: 7,
      ticketNumber: 7,
      beforeTicketNumber: 6,
      punchNumber: 7,
      lastPunchNumber: 9,
      appNumber: 7,
    };
    const nulls = new Proxy({} as JobEventData, {
      get: (_t, k) =>
        k === "fields" ? [] : typeof k === "string" && k in numbers ? numbers[k] : null,
      has: () => true,
    });
    for (const action of JOB_EVENT_ACTIONS) {
      const text = describeJobEvent(action, nulls);
      expect(text, action).toBeTruthy();
      expect(text, action).not.toMatch(LEAKS);
    }
  });
});
