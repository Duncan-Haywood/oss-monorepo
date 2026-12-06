// The key a customer's QuickBooks name is remembered under (services/quickbooks-customers.ts): the
// quote's customer company with whitespace collapsed and case folded, so "ACME  Inc" and "Acme Inc"
// are one customer. Shared so the batch card groups quotes by customer exactly as the server does.

export const collapseSpaces = (s: string) => s.replace(/\s+/g, " ").trim();

export const customerKey = (company: string) => collapseSpaces(company).toLowerCase();

// ---- the connected company's customer list (the send card's picker) ----

/** Legal-form words a books name often adds to the quote's company ("Example Robotics, LLC"). */
const LEGAL_FORMS = new Set([
  "inc",
  "incorporated",
  "llc",
  "pllc",
  "ltd",
  "limited",
  "co",
  "corp",
  "corporation",
  "company",
  "lp",
  "llp",
  "pc",
]);

/**
 * A loose key for spotting the same company spelled two ways: case, punctuation, "&"/"and", a
 * leading "The" and trailing legal forms ignored. "The Acme Co." and "ACME, LLC" share one.
 * Only ever used to suggest a name, never to pick one without the estimator.
 */
export function looseCompanyKey(name: string): string {
  const words = name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\./g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  while (words.length > 1 && LEGAL_FORMS.has(words[words.length - 1] ?? "")) words.pop();
  if (words.length > 1 && words[0] === "the") words.shift();
  return words.join(" ");
}

/** One entry of the books' customer list as the card sees it (QuickBooksCustomersDto). */
export interface BooksCustomer {
  /** Display name, or "Customer:Job" for a job. */
  name: string;
  company: string | null;
  job: boolean;
}

export type BooksNameMatch =
  /** The books have this exact name: the send uses that customer as it is. */
  | { kind: "exact" }
  /** Not exact, but the books have these names for what looks like the same company. */
  | { kind: "close"; names: string[] }
  /** A Customer:Job the books lack: the send refuses it. */
  | { kind: "missing-job" }
  /** A new name: the send adds it as a customer. */
  | { kind: "new" };

const MAX_SUGGESTIONS = 3;

/**
 * How the name on the card stands against the books' customer list. Close names are the
 * customers (and jobs) whose name, company name or job's own name has the same loose key, plus a
 * different-case spelling of the same name; at most three, customers before jobs.
 */
export function matchBooksName(typed: string, list: readonly BooksCustomer[]): BooksNameMatch {
  const name = collapseSpaces(typed);
  if (!name) return { kind: "new" };
  if (list.some((c) => c.name === name)) return { kind: "exact" };
  const colon = name.lastIndexOf(":");
  const job = colon >= 0;
  const target = looseCompanyKey(job ? name.slice(colon + 1) : name);
  const lower = name.toLowerCase();
  const close = target
    ? list.filter((c) => {
        if (c.name.toLowerCase() === lower) return true;
        const own = c.job ? c.name.slice(c.name.lastIndexOf(":") + 1) : c.name;
        return (
          looseCompanyKey(own) === target ||
          (c.company !== null && looseCompanyKey(c.company) === target)
        );
      })
    : [];
  if (close.length > 0) {
    const ordered = [...close.filter((c) => !c.job), ...close.filter((c) => c.job)];
    return { kind: "close", names: ordered.slice(0, MAX_SUGGESTIONS).map((c) => c.name) };
  }
  return job ? { kind: "missing-job" } : { kind: "new" };
}

/**
 * How several names stand against the books at once: the batch card's line above its customer
 * names ("2 already in your QuickBooks, 1 close to a name there, 1 new"). Blank names count as
 * new, as `matchBooksName` treats them.
 */
export function countBooksMatches(
  names: readonly string[],
  list: readonly BooksCustomer[],
): Record<BooksNameMatch["kind"], number> {
  const counts = { exact: 0, close: 0, "missing-job": 0, new: 0 };
  for (const name of names) counts[matchBooksName(name, list).kind] += 1;
  return counts;
}
