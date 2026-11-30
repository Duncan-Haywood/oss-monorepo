// The two getting-started reminder emails, as words and links (the worker picks who gets them and
// sends them: src/worker/services/getting-started/reminders.ts; rules in docs/EMAIL.md,
// "Getting-started reminders"). Both are written from the same checklist the dashboard shows
// (getting-started.ts), so an email never calls a step done that the page does not. Same shape as
// Job Shop Quote's and PayApps' reminders, in this app's plain-text style.
//
// - "start": once per organization, 3 to 30 days after it was created, while not one requirement of
//   its level has been assessed. How to begin: the Controls tab, or "Import spreadsheet" for a shop
//   that already tracks the controls in Excel.
// - "next-step": once per organization, 7 to 60 days after it was created, when at least one
//   requirement is assessed and the checklist is not finished. What is done, and the next step.
// Pure: the wording is tested without a database.
import type { GettingStartedResponse, GettingStartedStep } from "./getting-started";

/** Days after the organization was created before each reminder, and after which it is never sent. */
export const START_AFTER_DAYS = 3;
export const START_UNTIL_DAYS = 30;
export const NEXT_STEP_AFTER_DAYS = 7;
export const NEXT_STEP_UNTIL_DAYS = 60;

export const ONBOARDING_KINDS = ["start", "next-step"] as const;
export type OnboardingKind = (typeof ONBOARDING_KINDS)[number];

export interface OnboardingEmail {
  subject: string;
  text: string;
}

export interface OnboardingOpts {
  appUrl: string;
  orgName: string;
  daysSinceCreated: number;
  /** Requirements of the checklist's level with a status other than "not assessed". */
  assessed: number;
  /** Requirements at that level (15 or 110). */
  requirements: number;
}

/** GET/PUT /api/orgs/:orgId/getting-started/emails: the signed-in member's own switch. */
export interface GettingStartedEmailSettings {
  on: boolean;
  /** Only owners get these emails; other members see no switch. */
  eligible: boolean;
  /** False when this deployment cannot send mail yet. */
  delivers: boolean;
}

/** Control characters and line breaks out, runs of spaces folded, cut to `max`. */
export function oneLine(s: string, max: number): string {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    out += c < 0x20 || c === 0x7f ? " " : ch;
  }
  const flat = out.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

const days = (d: number) => {
  const n = Math.max(0, Math.floor(d));
  return n === 1 ? "a day" : `${n} days`;
};

const base = (appUrl: string) => appUrl.replace(/\/+$/, "");
const tabLink = (appUrl: string, tab: string) => `${base(appUrl)}/?tab=${tab}`;

function footer(appUrl: string, org: string, last: boolean): string[] {
  return [
    "CMMC Workspace keeps your own records. It is not a certification or a determination of your",
    "CMMC status, and it submits nothing to SPRS.",
    "",
    last
      ? "This is the last getting-started reminder we send for this organization."
      : "We send at most one more getting-started reminder for this organization.",
    `You get it because you own ${org} in CMMC Workspace. Turn these reminders off under the`,
    `getting-started checklist on the dashboard: ${base(appUrl)}/`,
  ];
}

/**
 * The line added under the footer for one recipient: their own signed stop link (the worker builds
 * it). Left off when the deployment has no signing secret.
 */
export function stopLinkLine(pageUrl: string): string {
  return `Or stop them with one click, no sign-in needed: ${pageUrl}`;
}

const orgLabel = (name: string) => oneLine(name, 80) || "your organization";

/** The "start" reminder, or null once any requirement is assessed (then "next-step" takes over). */
export function startEmail(gs: GettingStartedResponse, o: OnboardingOpts): OnboardingEmail | null {
  if (o.assessed > 0 || o.requirements <= 0) return null;
  const org = orgLabel(o.orgName);
  const lvl = `Level ${gs.level}`;
  const profile = gs.steps.find((s) => s.key === "profile");
  return {
    subject: oneLine(`Start the ${lvl} self-assessment (${org})`, 160),
    text: [
      `You set up ${org} in CMMC Workspace ${days(o.daysSinceCreated)} ago. None of the`,
      `${o.requirements} ${lvl} requirements has been assessed yet, so the score, the SSP and the`,
      "POA&M have nothing to work from.",
      "",
      "Two ways to begin:",
      "- Open the Controls tab, take the first requirement, read what it asks and mark it met, not",
      "  met or not applicable, with a line on how your shop does it. The rest follow the same way.",
      '- Already track the controls in a spreadsheet? "Import spreadsheet" on the Controls tab reads',
      "  it (.xlsx or CSV) and shows what would change before anything is saved.",
      "",
      `Controls: ${tabLink(o.appUrl, "controls")}`,
      ...(profile && !profile.done
        ? [
            "",
            `Also open: ${profile.title}. ${oneLine(profile.detail, 200)}`,
            `  ${tabLink(o.appUrl, profile.tab)}`,
          ]
        : []),
      "",
      ...footer(o.appUrl, org, false),
    ].join("\n"),
  };
}

/**
 * The "next-step" reminder, or null when it should not go: nothing assessed yet (the "start"
 * reminder's job) or the checklist finished.
 */
export function nextStepEmail(
  gs: GettingStartedResponse,
  o: OnboardingOpts,
): OnboardingEmail | null {
  if (o.assessed <= 0 || gs.done >= gs.total) return null;
  // The assessment first when it is unfinished: every other step leans on it.
  const assess = gs.steps.find((s) => s.key === "assess" && !s.done);
  const next: GettingStartedStep | undefined = assess ?? gs.steps.find((s) => !s.done);
  if (!next) return null;
  const org = orgLabel(o.orgName);
  const done = gs.steps.filter((s) => s.done);
  return {
    subject: oneLine(`Next for ${org} in CMMC Workspace: ${next.title}`, 160),
    text: [
      `You set up ${org} in CMMC Workspace ${days(o.daysSinceCreated)} ago, and ${o.assessed} of the`,
      `${o.requirements} Level ${gs.level} requirements are assessed so far.`,
      "",
      ...(done.length > 0
        ? [`Done (${done.length} of ${gs.total}):`, ...done.map((s) => `- ${s.title}`), ""]
        : []),
      `Next: ${next.title}. ${oneLine(next.detail, 300)}`,
      `  ${tabLink(o.appUrl, next.tab)}`,
      "",
      ...footer(o.appUrl, org, true),
    ].join("\n"),
  };
}
