import { allForms, listForms, MO_RESIDENTIAL_FORM_ID as PACKAGE_ID } from "@lien-waivers";
import { describe, expect, it } from "vitest";
import { asksMoResidential, MO_RESIDENTIAL_FORM_ID, preselectedFormId } from "./mo-waiver-form";

const finalIds = allForms("MO")
  .filter((f) => f.kind === "unconditional-final")
  .map((f) => f.id);
const general = listForms("MO").find((f) => f.kind === "unconditional-final")?.id;

describe("Missouri residential waiver form, preselected from the job", () => {
  it("names the same form id as the package", () => {
    expect(MO_RESIDENTIAL_FORM_ID).toBe(PACKAGE_ID);
    expect(finalIds).toContain(MO_RESIDENTIAL_FORM_ID);
    expect(general).toBeDefined();
  });

  it("answered residential: the statutory form", () => {
    expect(preselectedFormId("MO", true, finalIds)).toBe(MO_RESIDENTIAL_FORM_ID);
    expect(preselectedFormId("mo", true, finalIds)).toBe(MO_RESIDENTIAL_FORM_ID);
  });

  it("answered not residential: the general form", () => {
    expect(preselectedFormId("MO", false, finalIds)).toBe(general);
  });

  it("not known: nothing preselected, and the question is asked", () => {
    expect(preselectedFormId("MO", null, finalIds)).toBeUndefined();
    expect(preselectedFormId("MO", undefined, finalIds)).toBeUndefined();
    expect(asksMoResidential("MO", finalIds)).toBe(true);
  });

  it("other kinds, other states: untouched, and no question", () => {
    const progress = allForms("MO")
      .filter((f) => f.kind === "conditional-progress")
      .map((f) => f.id);
    expect(preselectedFormId("MO", true, progress)).toBeUndefined();
    expect(asksMoResidential("MO", progress)).toBe(false);
    const ks = allForms("KS")
      .filter((f) => f.kind === "unconditional-final")
      .map((f) => f.id);
    expect(preselectedFormId("KS", true, ks)).toBeUndefined();
    expect(asksMoResidential("KS", finalIds)).toBe(false);
  });
});
