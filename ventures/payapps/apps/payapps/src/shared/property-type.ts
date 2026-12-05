/**
 * The job's property type, where a state's lien law turns on it, and the waiver form it picks.
 *
 * Missouri prescribes one waiver form, the unconditional final waiver for residential real property
 * (Mo. Rev. Stat. § 429.016.27), and only on property § 429.016.1-.2 calls residential: new
 * residential construction (homes of four units or fewer, condominiums, townhouses, cooperatives,
 * and the streets and utilities on those parcels). Repair, remodeling or additions to an
 * owner-occupied home of four units or fewer fall under § 429.013 instead, and commercial work under
 * neither. PayApps cannot tell which a job is, so the user says once, on the job, and the waiver's
 * "Which form" starts on the form that answer points to. The user can still pick the other one.
 *
 * `lienResidential` (the lien deadline's "residential" box) is not reused: it means each deadline
 * state's own definition (New York, Ohio, Texas), which counts a remodel of a home as residential,
 * and Missouri's form does not.
 */

import type { WaiverKind } from "@lien-waivers";

export const PROPERTY_TYPES = ["new_residential", "existing_residential", "other"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const PROPERTY_TYPE_LABEL: Record<PropertyType, string> = {
  new_residential:
    "New residential construction (homes of four units or fewer, condominiums, townhouses)",
  existing_residential: "Repair, remodel or addition to an existing home",
  other: "Commercial, industrial or other work",
};

/** States whose waiver form choice reads the job's property type. */
export const PROPERTY_TYPE_STATES: readonly string[] = ["MO"];

export interface FormChoice {
  id: string;
  /** Set on a form offered for only some jobs (Missouri's residential form). */
  appliesTo: string | null;
}

export interface FormPick {
  formId: string;
  /** Why this form starts selected, in a sentence the user reads under "Which form". */
  reason: string;
}

/**
 * The form to start on among `choices` (one state's forms of one kind), given the job's property
 * type; null when the property type does not decide it (unknown, another state, another kind), so
 * the first choice stands as before.
 */
export function pickForm(
  state: string | null,
  kind: WaiverKind,
  propertyType: PropertyType | null,
  choices: readonly FormChoice[],
): FormPick | null {
  if (state !== "MO" || kind !== "unconditional-final" || !propertyType) return null;
  // Missouri's one form offered beside the general ones (`alternativeForms("MO")`) is the residential one.
  const statutory = choices.find((c) => c.appliesTo);
  const general = choices.find((c) => !c.appliesTo);
  if (propertyType === "new_residential") {
    return statutory
      ? {
          formId: statutory.id,
          reason:
            "This job is marked new residential construction, where Missouri accepts an unconditional final waiver only on this form (§ 429.016.27).",
        }
      : null;
  }
  return general
    ? {
        formId: general.id,
        reason:
          propertyType === "existing_residential"
            ? "This job is marked a repair, remodel or addition to an existing home, which Missouri's residential form does not cover (§ 429.013 governs it), so the general form is selected."
            : "This job is marked commercial or other work, which Missouri's residential form does not cover, so the general form is selected.",
      }
    : null;
}

/** Whether "Which form" should ask the job's property type (it decides a choice there). */
export function asksPropertyType(state: string | null, kind: WaiverKind): boolean {
  return state !== null && PROPERTY_TYPE_STATES.includes(state) && kind === "unconditional-final";
}
