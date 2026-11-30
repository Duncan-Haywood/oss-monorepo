// Inbound RFQ email: is a reply from a colleague of the RFQ's sender? (services/inbound,
// `threadParent`; docs/EMAIL.md, "A later email in the thread"). Buyers hand an RFQ to a colleague
// ("Sam in purchasing will confirm the quantity"), and that colleague replies from their own
// address. A reply joins the RFQ when its sender shares the RFQ sender's exact mail domain, the
// domain is a company's own (not a free mailbox provider, where two addresses say nothing about
// one another), and Cloudflare's SPF/DKIM/DMARC results show the reply's address is real. Pure.

/**
 * Mailbox providers anyone can sign up to: an address there is a person, not a company, so a
 * shared domain is no sign of a shared employer. Not exhaustive: at an unlisted provider a stranger
 * would still need the RFQ's own Message-ID (known to the buyer's thread, not to the public), a
 * verified address, and a place on the shop's allowlist when the shop keeps one.
 */
export const FREE_MAIL_DOMAINS: ReadonlySet<string> = new Set([
  "aol.com",
  "fastmail.com",
  "gmail.com",
  "googlemail.com",
  "gmx.com",
  "gmx.de",
  "gmx.net",
  "hey.com",
  "hotmail.co.uk",
  "hotmail.com",
  "icloud.com",
  "live.com",
  "mac.com",
  "mail.com",
  "me.com",
  "msn.com",
  "outlook.com",
  "pm.me",
  "proton.me",
  "protonmail.com",
  "qq.com",
  "tutanota.com",
  "web.de",
  "yahoo.co.uk",
  "yahoo.com",
  "yandex.com",
  "yandex.ru",
  "ymail.com",
  "zoho.com",
  "comcast.net",
  "att.net",
  "verizon.net",
  "sbcglobal.net",
  "bellsouth.net",
  "charter.net",
  "cox.net",
  "earthlink.net",
  // Regional consumer mail and ISP mailboxes (2026-11-30): shops in the UK, Canada, Australia and
  // Europe get RFQs from sole traders on these, and two of them say nothing about each other.
  "btinternet.com",
  "sky.com",
  "talktalk.net",
  "virginmedia.com",
  "ntlworld.com",
  "live.co.uk",
  "rogers.com",
  "shaw.ca",
  "sympatico.ca",
  "videotron.ca",
  "telus.net",
  "yahoo.ca",
  "hotmail.ca",
  "bigpond.com",
  "optusnet.com.au",
  "iinet.net.au",
  "xtra.co.nz",
  "t-online.de",
  "freenet.de",
  "arcor.de",
  "hotmail.de",
  "yahoo.de",
  "outlook.de",
  "orange.fr",
  "free.fr",
  "laposte.net",
  "sfr.fr",
  "hotmail.fr",
  "yahoo.fr",
  "libero.it",
  "virgilio.it",
  "alice.it",
  "hotmail.it",
  "seznam.cz",
  "wp.pl",
  "o2.pl",
  "interia.pl",
  "onet.pl",
  "bluewin.ch",
  "gmx.at",
  "gmx.ch",
  "mail.ru",
  "rediffmail.com",
]);

/** The lower-cased domain of an address, or null. */
export function mailDomain(address: string | null | undefined): string | null {
  if (!address) return null;
  const a = address.trim().toLowerCase();
  const at = a.lastIndexOf("@");
  if (at <= 0) return null;
  const d = a.slice(at + 1);
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) ? d : null;
}

/** A company's own domain: valid and not a free mailbox provider. */
export function isCompanyDomain(domain: string | null): domain is string {
  return domain !== null && !FREE_MAIL_DOMAINS.has(domain);
}

/**
 * `verifiedSender` is an address SPF/DKIM/DMARC vouched for (null when none did). True when it is
 * another address at the RFQ sender's own company domain. The same address is not a colleague: the
 * same-sender rule covers it.
 */
export function isColleague(rfqSender: string | null, verifiedSender: string | null): boolean {
  const a = rfqSender?.trim().toLowerCase() ?? null;
  const b = verifiedSender?.trim().toLowerCase() ?? null;
  if (!a || !b || a === b) return false;
  const d = mailDomain(a);
  return isCompanyDomain(d) && mailDomain(b) === d;
}
