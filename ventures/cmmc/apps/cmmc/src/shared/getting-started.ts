// The dashboard's getting-started checklist: the first things a new shop does, each read from the
// records the workspace already keeps (no step is ticked by hand, so nothing can say "done" that isn't).

export type GettingStartedTab = "settings" | "controls" | "assets" | "affirmations";

export type GettingStartedKey = "profile" | "assess" | "evidence" | "assets" | "team" | "affirm";

export interface GettingStartedStep {
  key: GettingStartedKey;
  title: string;
  detail: string;
  done: boolean;
  /** The workspace tab where the step is done. */
  tab: GettingStartedTab;
}

export interface GettingStartedInput {
  level: 1 | 2;
  profile: { legalName: string; systemName: string; systemDescription: string };
  /** Requirements of `level` with a status other than "not assessed". */
  assessed: number;
  /** Requirements at `level` (15 or 110). */
  total: number;
  evidenceFiles: number;
  assets: number;
  /** Members other than the first, plus pending invitations. */
  teammates: number;
  /** Seats the plan allows (null: no limit); a one-seat plan gets no "add a colleague" step. */
  maxMembers: number | null;
  /** An SPRS affirmation is recorded at `level`. */
  affirmed: boolean;
}

export interface GettingStartedResponse {
  level: 1 | 2;
  steps: GettingStartedStep[];
  done: number;
  total: number;
}

const filled = (s: string) => s.trim().length > 0;

export function gettingStartedSteps(i: GettingStartedInput): GettingStartedStep[] {
  const steps: GettingStartedStep[] = [
    {
      key: "profile",
      title: "Describe your company and the system in scope",
      detail:
        "Legal name, system name and a short description in Settings. The SSP opens with them.",
      done:
        filled(i.profile.legalName) &&
        filled(i.profile.systemName) &&
        filled(i.profile.systemDescription),
      tab: "settings",
    },
    {
      key: "assess",
      title: `Assess every Level ${i.level} requirement`,
      detail: `${i.assessed} of ${i.total} assessed. Mark each one met, not met or not applicable on the Controls tab.`,
      done: i.total > 0 && i.assessed >= i.total,
      tab: "controls",
    },
    {
      key: "evidence",
      title: "Attach evidence to a requirement",
      detail:
        "A screenshot, policy or log that shows a requirement is met, kept with its hash for the assessor.",
      done: i.evidenceFiles > 0,
      tab: "controls",
    },
  ];
  if (i.level === 2) {
    steps.push({
      key: "assets",
      title: "List the assets in scope",
      detail:
        "The computers, machines and cloud services that handle CUI, each with its scoping category (32 CFR 170.19).",
      done: i.assets > 0,
      tab: "assets",
    });
  }
  if (i.maxMembers === null || i.maxMembers > 1) {
    steps.push({
      key: "team",
      title: "Add a colleague",
      detail:
        "Whoever runs your IT or signs as affirming official, so they can answer their own requirements.",
      done: i.teammates > 0,
      tab: "settings",
    });
  }
  steps.push({
    key: "affirm",
    title: "Record your SPRS affirmation",
    detail:
      "Once the self-assessment is done your affirming official enters it in SPRS. Record it here and the dashboard tracks the yearly renewal.",
    done: i.affirmed,
    tab: "affirmations",
  });
  return steps;
}

export function gettingStarted(i: GettingStartedInput): GettingStartedResponse {
  const steps = gettingStartedSteps(i);
  return {
    level: i.level,
    steps,
    done: steps.filter((s) => s.done).length,
    total: steps.length,
  };
}
