import { afterEach, describe, expect, it, vi } from "vitest";
import { demoClock } from "./context";

describe("demoClock (the offline demo's FAKE_NOW)", () => {
  afterEach(() => vi.useRealTimers());
  const demo = { APP_ENV: "development", FAKE_EXTERNALS: "true" } as const;

  it("starts at FAKE_NOW and runs at real speed", () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-31T23:00:00Z") });
    const now = demoClock({ ...demo, FAKE_NOW: "2026-11-04T16:00:00Z" });
    expect(now?.().toISOString()).toBe("2026-11-04T16:00:00.000Z");
    vi.advanceTimersByTime(90_000);
    expect(now?.().toISOString()).toBe("2026-11-04T16:01:30.000Z");
    // A second request in the same isolate keeps the same timeline.
    expect(demoClock({ ...demo, FAKE_NOW: "2026-11-04T16:00:00Z" })?.().toISOString()).toBe(
      "2026-11-04T16:01:30.000Z",
    );
  });

  it("is the real clock in production, without FAKE_EXTERNALS, unset or unparseable", () => {
    const at = "2026-11-04T16:00:00Z";
    expect(demoClock({ APP_ENV: "production", FAKE_EXTERNALS: "true", FAKE_NOW: at })).toBeNull();
    expect(demoClock({ APP_ENV: "development", FAKE_NOW: at })).toBeNull();
    expect(demoClock(demo)).toBeNull();
    expect(demoClock({ ...demo, FAKE_NOW: "not a date" })).toBeNull();
  });
});
