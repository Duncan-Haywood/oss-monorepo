// The shop's follow-up template (ROADMAP "Quote follow-up, part 3"): the message every follow-up
// email form starts with, written once on the rate card instead of the built-in draft, so an
// estimator who rewrites the draft the same way each time stops doing it. Plain text with a few
// placeholders filled from the quote when the form opens; the estimator still edits before sending.
//
// Placeholders are a closed set so a typo ("{contct}") is refused on save rather than mailed to a
// customer. An empty fact (no contact on the quote, a quote sent before the sent day was kept) falls
// back to words that still read: "Hello {contact}," becomes "Hello there,".

export const MAX_FOLLOW_UP_TEMPLATE = 2000;

/**
 * A shop keeps two templates: one for the first follow-up email on a quote, one for the second and
 * later ones ("checking in again"), since a shop that chases twice does not word both the same.
 */
export type FollowUpTemplateSlot = "first" | "later";

/** Which template slot a follow-up uses, from the follow-up emails already sent for the quote. */
export const followUpTemplateSlot = (followUpEmailsSent: number): FollowUpTemplateSlot =>
  followUpEmailsSent > 0 ? "later" : "first";

/**
 * The template a follow-up starts from, and which slot it came from: a later follow-up uses the
 * later template, else the first one (so a shop with one template keeps it on every follow-up, as
 * before the later slot existed); null when neither is written and the built-in draft applies.
 */
export function pickFollowUpTemplate(
  slot: FollowUpTemplateSlot,
  templates: { first: string | null | undefined; later: string | null | undefined },
): { template: string; used: FollowUpTemplateSlot } | null {
  const later = cleanFollowUpTemplate(templates.later);
  if (slot === "later" && later) return { template: later, used: "later" };
  const first = cleanFollowUpTemplate(templates.first);
  return first ? { template: first, used: "first" } : null;
}

export const FOLLOW_UP_PLACEHOLDERS = ["contact", "quote", "sent", "sender", "shop"] as const;
export type FollowUpPlaceholder = (typeof FOLLOW_UP_PLACEHOLDERS)[number];

/** What each placeholder stands for, in the rate card's hint. */
export const FOLLOW_UP_PLACEHOLDER_HELP: Record<FollowUpPlaceholder, string> = {
  contact: 'the quote\'s customer contact ("there" when the quote has none)',
  quote: "the quote number and revision, Q-1001 Rev 2",
  sent: 'the day the quote was sent ("recently" when not known)',
  sender: "the estimator sending the follow-up",
  shop: "the shop's name",
};

export interface FollowUpTemplateFacts {
  customerName: string | null;
  quoteLabel: string;
  sentDay: string | null;
  senderName: string | null;
  shopName: string;
}

const FALLBACK: Partial<Record<FollowUpPlaceholder, string>> = {
  contact: "there",
  sent: "recently",
};

const TOKEN = /\{([^{}\n]{0,40})\}/g;

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

function value(p: FollowUpPlaceholder, f: FollowUpTemplateFacts): string {
  const raw =
    p === "contact"
      ? f.customerName
      : p === "quote"
        ? f.quoteLabel
        : p === "sent"
          ? f.sentDay
          : p === "sender"
            ? f.senderName
            : f.shopName;
  const v = oneLine(raw ?? "").slice(0, 120);
  return v || FALLBACK[p] || "";
}

const isPlaceholder = (s: string): s is FollowUpPlaceholder =>
  (FOLLOW_UP_PLACEHOLDERS as readonly string[]).includes(s);

/** The template's line endings normalised and trailing spaces cut; null when nothing is left. */
export function cleanFollowUpTemplate(t: string | null | undefined): string | null {
  if (!t) return null;
  const s = t
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
  return s.trim() ? s : null;
}

/**
 * Why the template cannot be saved, or null when it can: a placeholder outside the list (named, so
 * the admin can fix the typo), or one too long to be any placeholder.
 */
export function followUpTemplateError(t: string): string | null {
  const unknown = new Set<string>();
  for (const m of t.matchAll(TOKEN)) {
    const name = (m[1] ?? "").trim().toLowerCase();
    if (!isPlaceholder(name)) unknown.add(`{${m[1]}}`);
  }
  if (unknown.size === 0) return null;
  const list = [...unknown].slice(0, 3).join(", ");
  const known = FOLLOW_UP_PLACEHOLDERS.map((p) => `{${p}}`).join(", ");
  return `Unknown placeholder ${list}: use ${known}`;
}

/** The template with every placeholder filled from the quote. Case and spaces inside braces are forgiven. */
export function renderFollowUpTemplate(template: string, f: FollowUpTemplateFacts): string {
  const clean = cleanFollowUpTemplate(template) ?? "";
  return clean.replace(TOKEN, (whole, inner: string) => {
    const name = inner.trim().toLowerCase();
    return isPlaceholder(name) ? value(name, f) : whole;
  });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * An edited follow-up turned back into a template, for "Save as the shop's template" on the form:
 * this quote's facts (quote label, contact, sender, sent day, shop name) put back as placeholders,
 * longest first so "Q-1001 Rev 2" is taken whole. A fact shorter than three characters is left as
 * typed, since it would match inside ordinary words.
 */
export function toFollowUpTemplate(message: string, f: FollowUpTemplateFacts): string {
  const facts: [FollowUpPlaceholder, string][] = (
    [
      ["quote", f.quoteLabel],
      ["contact", f.customerName],
      ["sender", f.senderName],
      ["sent", f.sentDay],
      ["shop", f.shopName],
    ] as [FollowUpPlaceholder, string | null][]
  )
    .map(([p, v]) => [p, oneLine(v ?? "")] as [FollowUpPlaceholder, string])
    .filter(([, v]) => v.length >= 3)
    .sort((a, b) => b[1].length - a[1].length);
  // A literal "{...}" the estimator typed stays as typed; the save's check names it.
  let out = cleanFollowUpTemplate(message) ?? "";
  for (const [p, v] of facts) {
    const re = new RegExp(`(^|[^\\w{])${escapeRe(v)}(?![\\w}])`, "g");
    out = out.replace(re, (_m, pre: string) => `${pre}{${p}}`);
  }
  return out;
}
