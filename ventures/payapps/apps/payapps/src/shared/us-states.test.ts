import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LIEN_DEADLINE_STATES } from "./lien-deadline";
import * as states from "./lien-deadline-states";
import { stateName, stateOptionGroups, stateOptionGroupsLedBy, US_STATES } from "./us-states";

describe("the property-state picker's list", () => {
  it("has the fifty states and DC, each code once", () => {
    expect(US_STATES).toHaveLength(51);
    expect(new Set(US_STATES.map((s) => s.code)).size).toBe(51);
    for (const s of US_STATES) expect(s.code).toMatch(/^[A-Z]{2}$/);
  });

  it("names every state whose lien deadline PayApps counts", () => {
    const codes = new Set(US_STATES.map((s) => s.code));
    for (const s of LIEN_DEADLINE_STATES) expect(codes.has(s)).toBe(true);
  });

  it("splits counted states from the rest, together the whole list", () => {
    const g = stateOptionGroups();
    expect(g.counted.map((s) => s.code).sort()).toEqual([...LIEN_DEADLINE_STATES].sort());
    expect(g.counted.length + g.other.length).toBe(51);
    expect(g.other.some((s) => s.code === "TN")).toBe(true);
    expect(g.saved).toBeNull();
  });

  it("keeps a saved code that is not a state, so opening the picker does not clear it", () => {
    expect(stateOptionGroups("pr").saved).toEqual({ code: "PR", name: "PR (as saved)" });
    expect(stateOptionGroups("GA").saved).toBeNull();
    expect(stateOptionGroups("").saved).toBeNull();
  });

  it("names a code", () => {
    expect(stateName("md")).toBe("Maryland");
    expect(stateName("ZZ")).toBe("ZZ");
  });
});

describe("a panel's own lead states (the waiver and notice pickers)", () => {
  it("leads with the given states, the rest after, together the whole list", () => {
    const g = stateOptionGroupsLedBy(["tx", "AZ", "ZZ"]);
    expect(g.counted.map((s) => s.code)).toEqual(["AZ", "TX"]);
    expect(g.counted.length + g.other.length).toBe(51);
    expect(g.other.some((s) => s.code === "TX")).toBe(false);
  });

  it("still keeps a saved code that is not a state", () => {
    expect(stateOptionGroupsLedBy(["TX"], "PR").saved).toEqual({
      code: "PR",
      name: "PR (as saved)",
    });
    expect(stateOptionGroupsLedBy([], "TX").saved).toBeNull();
  });
});

// The pickers ride on the pay-app, org and new-job pages. Importing lien-deadline.ts here put every
// state's lien, bond and retainage rules (about 28 kB gz) into those pages' first download for one
// membership test (docs/history/payapps-us-states-lien-split-perf-2026-12-06.md).
describe("the picker's imports", () => {
  const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
  const imports = (src: string) => [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);

  it("take the counted states from the small list module, not the rules", () => {
    expect(imports(read("./us-states.ts"))).toEqual(["./lien-deadline-states"]);
    expect(imports(read("./lien-deadline-states.ts"))).toEqual([]);
  });

  it("see the same list the rules use", () => {
    expect(states.LIEN_DEADLINE_STATES).toBe(LIEN_DEADLINE_STATES);
    expect(states.isLienDeadlineState("TX")).toBe(true);
    expect(states.isLienDeadlineState("MO")).toBe(false);
    expect(states.isLienDeadlineState("tx")).toBe(false);
    expect(states.isLienDeadlineState(null)).toBe(false);
  });
});
