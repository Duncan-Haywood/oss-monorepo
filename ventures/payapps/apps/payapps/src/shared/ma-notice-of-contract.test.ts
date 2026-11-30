import { describe, expect, it } from "vitest";
import { asksNoticeOfContract, pickMaForm } from "./ma-notice-of-contract";

const general = { id: "MA/conditional-progress/generic", appliesTo: null };
const statutory = {
  id: "MA/conditional-progress/statutory-partial-subordination",
  appliesTo: "A partial (progress) waiver ... notice of contract under c. 254, § 2.",
};
const both = [general, statutory];

describe("Massachusetts notice of contract picks the waiver form", () => {
  it("a notice on record starts on § 32(4)'s form", () => {
    const p = pickMaForm("MA", "conditional-progress", true, both);
    expect(p?.formId).toBe(statutory.id);
    expect(p?.reason).toMatch(/§ 32\(4\)/);
  });
  it("no notice starts on the general form", () => {
    expect(pickMaForm("MA", "conditional-progress", false, both)?.formId).toBe(general.id);
  });
  it("not known, another kind or another state decides nothing", () => {
    expect(pickMaForm("MA", "conditional-progress", null, both)).toBeNull();
    expect(pickMaForm("MA", "unconditional-final", true, both)).toBeNull();
    expect(pickMaForm("MO", "conditional-progress", true, both)).toBeNull();
    expect(pickMaForm(null, "conditional-progress", true, both)).toBeNull();
  });
  it("a missing form leaves the choice alone", () => {
    expect(pickMaForm("MA", "conditional-progress", true, [general])).toBeNull();
    expect(pickMaForm("MA", "conditional-progress", false, [statutory])).toBeNull();
  });
  it("asks only on a Massachusetts conditional progress waiver", () => {
    expect(asksNoticeOfContract("MA", "conditional-progress")).toBe(true);
    expect(asksNoticeOfContract("MA", "conditional-final")).toBe(false);
    expect(asksNoticeOfContract("MO", "conditional-progress")).toBe(false);
  });
});
