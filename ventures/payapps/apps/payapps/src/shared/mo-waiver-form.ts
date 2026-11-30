// Missouri's residential waiver form, preselected from the job (pure; client and worker).
//
// Mo. Rev. Stat. § 429.016.27 prescribes one form: an unconditional final waiver, valid on
// residential real property only on that form (§ 429.016.1-.2: new residential construction, homes
// of four units or fewer, condominiums, townhouses; not a remodel of an owner-occupied home, and not
// commercial work). packages/lien-waivers offers it beside Missouri's general unconditional final
// form. Whether a job is that property is the contractor's to know, so the job records their answer
// (`projects.mo_residential`, migration 0112) and the waiver panel preselects the matching form. The
// user can still pick the other one; nothing is decided for them.

/** Must equal `MO_RESIDENTIAL_FORM_ID` in packages/lien-waivers/src/mo.ts (tested). */
export const MO_RESIDENTIAL_FORM_ID = "MO/unconditional-final/statutory-residential";

/**
 * The form to preselect among `choiceIds` (the forms offered for the chosen state and kind), or
 * undefined to keep the usual first choice. Only a Missouri choice that includes the residential
 * form is affected: answered yes, that form; answered no, the first other one; not known, nothing.
 */
export function preselectedFormId(
  state: string | null | undefined,
  moResidential: boolean | null | undefined,
  choiceIds: readonly string[],
): string | undefined {
  if (state?.toUpperCase() !== "MO" || !choiceIds.includes(MO_RESIDENTIAL_FORM_ID))
    return undefined;
  if (moResidential === true) return MO_RESIDENTIAL_FORM_ID;
  if (moResidential === false) return choiceIds.find((id) => id !== MO_RESIDENTIAL_FORM_ID);
  return undefined;
}

/** Whether the waiver panel should ask the job's Missouri question for these choices. */
export function asksMoResidential(
  state: string | null | undefined,
  choiceIds: readonly string[],
): boolean {
  return state?.toUpperCase() === "MO" && choiceIds.includes(MO_RESIDENTIAL_FORM_ID);
}
