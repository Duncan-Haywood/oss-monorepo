/**
 * Massachusetts: the job's notice of contract, and the waiver form it picks.
 *
 * Mass. Gen. Laws c. 254 § 32 voids agreements that bar or subordinate lien rights, except as
 * § 32(1)-(4) list; exception (4) is a partial waiver and subordination given by a person who has
 * filed or recorded a notice of contract under § 2, "substantially in the following form with no
 * material deviation therefrom" (packages/lien-waivers/src/ma.ts). That form is a conditional
 * progress waiver offered beside the general one (`alternativeForms("MA")`). PayApps cannot know
 * whether a notice was filed, so the user says once, on the job, and "Which form" starts on the form
 * that answer points to. The user can still pick the other one.
 */

import type { WaiverKind } from "@lien-waivers";
import type { FormChoice, FormPick } from "./property-type";

/**
 * The form to start on among `choices` (one state's forms of one kind), given whether the job's
 * notice of contract was filed; null when the answer does not decide it (not known, another state,
 * another kind), so the first choice stands as before.
 */
export function pickMaForm(
  state: string | null,
  kind: WaiverKind,
  noticeOfContract: boolean | null,
  choices: readonly FormChoice[],
): FormPick | null {
  if (state !== "MA" || kind !== "conditional-progress" || noticeOfContract === null) return null;
  // Massachusetts' one form offered beside the general ones is § 32(4)'s partial waiver.
  const statutory = choices.find((c) => c.appliesTo);
  const general = choices.find((c) => !c.appliesTo);
  if (noticeOfContract) {
    return statutory
      ? {
          formId: statutory.id,
          reason:
            "This job has a notice of contract on record, and Massachusetts lets you give a partial waiver only substantially in this form (c. 254 § 32(4)).",
        }
      : null;
  }
  return general
    ? {
        formId: general.id,
        reason:
          "This job is marked as having no notice of contract filed, so § 32(4)'s form does not apply and the general form is selected.",
      }
    : null;
}

/** Whether "Which form" should ask about the notice of contract (it decides a choice there). */
export function asksNoticeOfContract(state: string | null, kind: WaiverKind): boolean {
  return state === "MA" && kind === "conditional-progress";
}
