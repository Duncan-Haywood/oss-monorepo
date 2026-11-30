// The two getting-started reminder emails, as words and links (the worker picks who gets them and
// sends them: services/onboarding-reminders.ts; docs/EMAIL.md, "Getting-started reminders"). Both
// are built from the same checklist the quote log shows (getting-started.ts), so an email never
// says a step is done when the page says it is not. Same shape as PayApps' reminders
// (ventures/payapps/.../shared/onboarding-email.ts), in this app's plain-text style.
//
// - No RFQ yet: once per shop, 3 to 30 days after the shop was created, while it has no real RFQ
//   (the sample RFQ never counts). The ways in: paste an email, forward to the RFQ address, the
//   sample.
// - First quote out: once per shop, 5 to 60 days after it was created, when a real RFQ is in but no
//   quote has left the shop. It names the next open step.
// Pure: the wording is tested without a database.
import type { GettingStarted, GettingStartedKey, GettingStartedTarget } from "./getting-started";
import { oneLine } from "./quote-email";

/** Days after the shop was created before each reminder, and after which it is never sent. */
export const NO_RFQ_AFTER_DAYS = 3;
export const NO_RFQ_UNTIL_DAYS = 30;
export const FIRST_SEND_AFTER_DAYS = 5;
export const FIRST_SEND_UNTIL_DAYS = 60;

export type OnboardingKind = "no-rfq" | "first-send";

export interface OnboardingEmail {
  /** Fixed text plus the shop's own name, on one line. */
  subject: string;
  text: string;
}

/** The app path for a checklist target (the same pages the checklist links to). */
export function targetPath(orgId: string, target: GettingStartedTarget | null): string {
  const org = `/app/${encodeURIComponent(orgId)}`;
  if (!target) return org;
  switch (target.page) {
    case "rate-card":
      return `${org}/rate-card`;
    case "rfqs":
      return `${org}/rfqs`;
    case "rfq":
      return `${org}/rfqs/${encodeURIComponent(target.rfqId)}`;
    case "quote":
      return `${org}/quotes/${encodeURIComponent(target.quoteId)}`;
    case "team":
      return `${org}/team`;
  }
}

const daysAgo = (d: number) => {
  const days = Math.max(0, Math.floor(d));
  return days === 1 ? "a day" : `${days} days`;
};

interface Opts {
  appUrl: string;
  orgId: string;
  shopName: string;
  daysSinceCreated: number;
}

function footer(base: string, orgId: string, last: boolean): string[] {
  return [
    last
      ? "This is the last getting-started reminder we send for this shop."
      : "We send at most one more getting-started reminder for this shop, once a real RFQ is in.",
    "You get it because you own this shop on Job Shop Quote. Turn these reminders off at the",
    `foot of the quote log: ${base}/app/${encodeURIComponent(orgId)}`,
  ];
}

/**
 * The line added under the footer for one recipient: their own signed stop link (no sign-in; the
 * worker builds it, services/onboarding-reminders.ts). Left off when the app has no signing secret.
 */
export function stopLinkLine(pageUrl: string): string {
  return `Or stop them with one click, no sign-in needed: ${pageUrl}`;
}

const step = (gs: GettingStarted, key: GettingStartedKey) => gs.steps.find((s) => s.key === key);

/**
 * The no-RFQ reminder, or null when the shop already has a real RFQ (then the first-send reminder
 * takes over). The sample RFQ alone does not stop it: looking around is not quoting.
 */
export function noRfqEmail(
  gs: GettingStarted,
  opts: Opts & { hasSample: boolean },
): OnboardingEmail | null {
  const rfq = step(gs, "rfq");
  if (!rfq || rfq.done) return null;
  const base = opts.appUrl.replace(/\/+$/, "");
  const shop = oneLine(opts.shopName, 80);
  const rate = step(gs, "rate-card");
  return {
    subject: oneLine(`Bring your first RFQ into Job Shop Quote (${shop})`, 160),
    text: [
      `You set up ${shop} on Job Shop Quote ${daysAgo(opts.daysSinceCreated)} ago. No customer RFQ`,
      "has come in yet, so there is nothing to quote.",
      "",
      "Pick the next RFQ that lands in your inbox and bring it in one of two ways:",
      "- paste the customer's email and attach its drawings on the RFQs page, or",
      "- forward the email to your shop's RFQ address, shown on the RFQs page.",
      'Then press "Extract" on it: the parts, quantities, materials and finishes are read from it',
      "for you to check before anything is priced.",
      "",
      ...(rate && !rate.done
        ? [
            `Before you price it: ${rate.detail}`,
            `  ${base}${targetPath(opts.orgId, rate.target)}`,
            "",
          ]
        : []),
      opts.hasSample
        ? "Your sample RFQ is still there to look around. It never counts and its parts are invented."
        : "Want to see one priced first? Open the sample RFQ on the RFQs page: a made-up customer's email with two parts.",
      "",
      `${rfq.title}:`,
      `  ${base}${targetPath(opts.orgId, rfq.target)}`,
      "",
      ...footer(base, opts.orgId, false),
    ].join("\n"),
  };
}

/**
 * The first-send reminder, or null when it should not go: no real RFQ yet (the no-RFQ reminder's
 * job), a quote already sent, or the checklist complete.
 */
export function firstSendEmail(gs: GettingStarted, opts: Opts): OnboardingEmail | null {
  if (gs.complete || !step(gs, "rfq")?.done || step(gs, "send")?.done) return null;
  const required = gs.steps.filter((s) => !s.optional);
  const next = required.find((s) => !s.done);
  if (!next) return null;
  const done = required.filter((s) => s.done);
  const base = opts.appUrl.replace(/\/+$/, "");
  const shop = oneLine(opts.shopName, 80);
  return {
    subject: oneLine(`Your first quote from ${shop} is one step closer`, 160),
    text: [
      `You set up ${shop} on Job Shop Quote ${daysAgo(opts.daysSinceCreated)} ago. No quote has`,
      "gone to a customer from it yet.",
      "",
      `Done so far (${done.length} of ${required.length}):`,
      ...done.map((s) => `- ${s.title}: ${oneLine(s.detail, 200)}`),
      "",
      `Next: ${next.title}. ${oneLine(next.detail, 300)}`,
      `  ${base}${targetPath(opts.orgId, next.target)}`,
      ...(next.key === "send"
        ? [
            "",
            'Sent it already, from your own email? Press "Mark sent" on the quote so it gets a',
            "follow-up day and counts in the win rate.",
          ]
        : []),
      "",
      ...footer(base, opts.orgId, true),
    ].join("\n"),
  };
}
