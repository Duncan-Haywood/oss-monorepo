// The company's own mailing address and telephone (migration 0121), saved once on the company and
// filled into the blanks every state form asks of the claimant. Before 2026-12-01 a sub typed its
// own address on every Michigan, Ohio and Wyoming notice, every Florida Notice to Owner, every
// Missouri and Michigan waiver, and every Miller Act notice and Texas lien affidavit.
//
// The field names are the forms' own (packages/lien-waivers): "claimantAddress" (Arizona's and
// Michigan's notices, Michigan's and Missouri's waivers), "lienorAddress" (Florida's Notice to
// Owner), "signerAddress" (Michigan's and Ohio's notices, Missouri's waiver: the company's address
// is the usual answer, and the user changes it), "claimantPhone" and "signerPhone" (Michigan's
// waiver, Missouri's waiver). Forms that ask name and address in one blank ("Your company: name and
// address") get both, one per line. Unset values are left out, so the form's own blank shows.

export interface CompanyContact {
  name: string;
  mailingAddress: string | null;
  phone: string | null;
}

/** The address as one block: trimmed lines, blank lines dropped, so "" stays "". */
export function cleanAddress(typed: string | null | undefined): string {
  return (typed ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");
}

/** "Name\naddress" for the blanks that take both; just the name until an address is saved. */
export function nameAndAddress(c: CompanyContact): string {
  return [c.name, cleanAddress(c.mailingAddress)].filter(Boolean).join("\n");
}

/** "Name\naddress\nTel. phone" for Wyoming's notice (§ 29-10-101(a)): "Name, address and telephone number ... and contact person". */
export function nameAddressPhone(c: CompanyContact): string {
  const phone = (c.phone ?? "").trim();
  return [nameAndAddress(c), phone ? `Tel. ${phone}` : ""].filter(Boolean).join("\n");
}

/** The field names `companyContactPrefill` can fill. */
export const COMPANY_CONTACT_KEYS: readonly string[] = [
  "claimantAddress",
  "lienorAddress",
  "signerAddress",
  "claimantPhone",
  "signerPhone",
];

/** The address and telephone blanks, keyed by the field names the forms use. */
export function companyContactPrefill(c: CompanyContact): Record<string, string> {
  const out: Record<string, string> = {};
  const address = cleanAddress(c.mailingAddress);
  const phone = (c.phone ?? "").trim();
  if (address) {
    out.claimantAddress = address;
    out.lienorAddress = address;
    out.signerAddress = address;
  }
  if (phone) {
    out.claimantPhone = phone;
    out.signerPhone = phone;
  }
  return out;
}

/**
 * The address on one line and the telephone after it ("12 Mill Rd, Joliet, IL 60431 - Tel. 815
 * 555 0100"), for the small line under "From (contractor)" on the G702 summary and the change order
 * request. "" when neither is saved, so the PDF prints nothing extra.
 */
export function contactLine(c: Partial<Pick<CompanyContact, "mailingAddress" | "phone">>): {
  address: string;
  full: string;
} {
  const address = cleanAddress(c.mailingAddress).split("\n").filter(Boolean).join(", ");
  const phone = (c.phone ?? "").trim();
  const full = [address, phone ? `Tel. ${phone}` : ""].filter(Boolean).join(" - ");
  return { address, full };
}
