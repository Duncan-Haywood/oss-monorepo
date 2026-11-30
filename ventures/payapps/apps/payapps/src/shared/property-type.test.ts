// The job's property type picks Missouri's statutory residential waiver (§ 429.016.27) or the
// general form; everywhere else, and when not known, it decides nothing.
import { alternativeForms, listForms, MO_RESIDENTIAL_FORM_ID } from "@lien-waivers";
import { describe, expect, it } from "vitest";
import { asksPropertyType, pickForm } from "./property-type";

const moFinal = [...listForms("MO"), ...alternativeForms("MO")]
  .filter((f) => f.kind === "unconditional-final")
  .map((f) => ({ id: f.id, appliesTo: f.appliesTo ?? null }));

describe("pickForm", () => {
  it("offers Missouri's two unconditional final forms (the fixture this rests on)", () => {
    expect(moFinal.map((c) => c.id)).toContain(MO_RESIDENTIAL_FORM_ID);
    expect(moFinal.filter((c) => !c.appliesTo)).toHaveLength(1);
  });

  it("picks the statutory form on new residential construction", () => {
    const pick = pickForm("MO", "unconditional-final", "new_residential", moFinal);
    expect(pick?.formId).toBe(MO_RESIDENTIAL_FORM_ID);
    expect(pick?.reason).toContain("§ 429.016.27");
  });

  it("picks the general form on a remodel and on commercial work", () => {
    const general = moFinal.find((c) => !c.appliesTo)?.id;
    for (const t of ["existing_residential", "other"] as const) {
      const pick = pickForm("MO", "unconditional-final", t, moFinal);
      expect(pick?.formId).toBe(general);
      expect(pick?.formId).not.toBe(MO_RESIDENTIAL_FORM_ID);
    }
    expect(
      pickForm("MO", "unconditional-final", "existing_residential", moFinal)?.reason,
    ).toContain("§ 429.013");
  });

  it("decides nothing when the type is not known, in another state or for another kind", () => {
    expect(pickForm("MO", "unconditional-final", null, moFinal)).toBeNull();
    expect(pickForm("KS", "unconditional-final", "new_residential", moFinal)).toBeNull();
    expect(pickForm(null, "unconditional-final", "new_residential", moFinal)).toBeNull();
    for (const k of [
      "conditional-progress",
      "conditional-final",
      "unconditional-progress",
    ] as const)
      expect(pickForm("MO", k, "new_residential", moFinal)).toBeNull();
  });

  it("does not pick a form that is not among the choices", () => {
    const onlyGeneral = moFinal.filter((c) => !c.appliesTo);
    expect(pickForm("MO", "unconditional-final", "new_residential", onlyGeneral)).toBeNull();
    const onlyStatutory = moFinal.filter((c) => c.appliesTo);
    expect(pickForm("MO", "unconditional-final", "other", onlyStatutory)).toBeNull();
  });
});

describe("asksPropertyType", () => {
  it("asks only for a Missouri unconditional final waiver", () => {
    expect(asksPropertyType("MO", "unconditional-final")).toBe(true);
    expect(asksPropertyType("MO", "conditional-progress")).toBe(false);
    expect(asksPropertyType("MA", "unconditional-final")).toBe(false);
    expect(asksPropertyType(null, "unconditional-final")).toBe(false);
  });
});
