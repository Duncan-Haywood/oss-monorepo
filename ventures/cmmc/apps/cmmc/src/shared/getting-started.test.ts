import { describe, expect, it } from "vitest";
import { type GettingStartedInput, gettingStarted } from "./getting-started";

const empty: GettingStartedInput = {
  level: 2,
  profile: { legalName: "Acme", systemName: "", systemDescription: "" },
  assessed: 0,
  total: 110,
  evidenceFiles: 0,
  assets: 0,
  teammates: 0,
  maxMembers: 5,
  affirmed: false,
};

describe("gettingStarted", () => {
  it("lists six steps for a new Level 2 shop, none done", () => {
    const r = gettingStarted(empty);
    expect(r.steps.map((s) => s.key)).toEqual([
      "profile",
      "assess",
      "evidence",
      "assets",
      "team",
      "affirm",
    ]);
    expect(r.done).toBe(0);
    expect(r.total).toBe(6);
    expect(r.steps[1]?.detail).toContain("0 of 110 assessed");
  });

  it("drops the asset step at Level 1 and the colleague step on a one-seat plan", () => {
    const r = gettingStarted({ ...empty, level: 1, total: 15, maxMembers: 1 });
    expect(r.steps.map((s) => s.key)).toEqual(["profile", "assess", "evidence", "affirm"]);
    expect(r.steps[1]?.title).toBe("Assess every Level 1 requirement");
    expect(gettingStarted({ ...empty, maxMembers: null }).steps.some((s) => s.key === "team")).toBe(
      true,
    );
  });

  it("needs every profile field filled, not whitespace", () => {
    const p = (systemDescription: string) =>
      gettingStarted({
        ...empty,
        profile: { legalName: "Acme", systemName: "Shop network", systemDescription },
      }).steps[0]?.done;
    expect(p("   ")).toBe(false);
    expect(p("Two CNC cells and an office LAN")).toBe(true);
  });

  it("counts assessment done only when every requirement is assessed", () => {
    expect(gettingStarted({ ...empty, assessed: 109 }).steps[1]?.done).toBe(false);
    expect(gettingStarted({ ...empty, assessed: 110 }).steps[1]?.done).toBe(true);
    expect(gettingStarted({ ...empty, total: 0 }).steps[1]?.done).toBe(false);
  });

  it("is complete when every record exists", () => {
    const r = gettingStarted({
      ...empty,
      profile: { legalName: "Acme", systemName: "Shop", systemDescription: "LAN" },
      assessed: 110,
      evidenceFiles: 3,
      assets: 12,
      teammates: 1,
      affirmed: true,
    });
    expect(r.done).toBe(r.total);
  });
});
