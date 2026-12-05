// The county and the city or town a job's property is in (migration 0116). The state forms PayApps
// fills ask them by hand on every waiver, notice and affidavit: Georgia's and Mississippi's
// waivers head with "COUNTY OF ____" and ask the city and county the improvements are in,
// Massachusetts' § 32(4) partial waiver prints "____ COUNTY" and the city or town, Arizona's
// preliminary notice "____ County, Arizona", and the Texas lien affidavit the county whose clerk
// it is filed with. Saved once on the job, they fill those blanks; the user can still change one.
//
// The forms print the word "County" themselves, so the name is kept without it: "Travis County"
// is saved as "Travis". Louisiana's parishes are kept as typed (no Louisiana form asks a county).

/** "Travis County" -> "Travis"; "  fulton county " -> "fulton"; "" stays "". */
export function countyName(typed: string): string {
  return typed
    .trim()
    .replace(/\s+county\.?$/i, "")
    .trim();
}

/**
 * The blanks a job's county and city fill, keyed by the field names the forms use
 * (packages/lien-waivers). "county" is a form's heading county or the property's county: the
 * place the waiver is signed or the affidavit filed, usually the property's, so the user changes
 * it when it was signed elsewhere. Unset values are left out, so the form's own blank shows.
 */
export function propertyPlacePrefill(p: {
  propertyCounty: string | null;
  propertyCity: string | null;
}): Record<string, string> {
  const out: Record<string, string> = {};
  if (p.propertyCounty) {
    out.county = p.propertyCounty;
    out.propertyCounty = p.propertyCounty;
  }
  if (p.propertyCity) out.cityOrTown = p.propertyCity;
  return out;
}

/**
 * The new-job form's street address, state, county and city or town as the create request sends
 * them: the state upper-cased, blanks as null (the server saves the county without "County"). A
 * state that is not two letters is refused here, in the user's words, before the request goes
 * out (the form's picker only offers codes; the check stays for any other caller). The street
 * address is the job's `location`, printed on its change orders, RFIs, daily reports and schedule
 * and delay logs; until 2026-12-01 no form set it, so those PDFs printed an empty "Location".
 */
export function newJobPlace(typed: {
  address?: string;
  state: string;
  county: string;
  city: string;
}): {
  location: string | null;
  lienState: string | null;
  propertyCounty: string | null;
  propertyCity: string | null;
} {
  const state = typed.state.trim().toUpperCase();
  if (state && !/^[A-Z]{2}$/.test(state)) {
    throw new Error(
      "Enter the property's state as its two-letter code, like GA, or leave it blank",
    );
  }
  return {
    location: (typed.address ?? "").trim() || null,
    lienState: state || null,
    propertyCounty: typed.county.trim() || null,
    propertyCity: typed.city.trim() || null,
  };
}

/**
 * The job's address as the forms' property blanks print it: the street address (`location`) with
 * the city or town and the state the job keeps apart since 2026-12-01 ("12 Elm St" -> "12 Elm St,
 * Atlanta, GA"). Georgia's and Mississippi's waivers accept "the street address of the project"
 * as the property description, and a street with no town identifies nothing. A part the typed
 * address already names (any case, as a whole word) is not added again, so "12 Elm St, Atlanta
 * GA 30303" stays as typed. With no street address there is nothing to describe: null, and the
 * form's own blank shows. The ZIP code is never invented.
 */
export function jobAddress(p: {
  location: string | null;
  propertyCity: string | null;
  lienState: string | null;
}): string | null {
  const street = (p.location ?? "").trim();
  if (!street) return null;
  const parts = [street];
  const city = (p.propertyCity ?? "").trim();
  if (city && !namesWord(street, city)) parts.push(city);
  const state = (p.lienState ?? "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(state) && !namesWord(street, state)) parts.push(state);
  return parts.join(", ");
}

/** Whether `text` holds `word` as a whole word or phrase, ignoring case. */
function namesWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "iu").test(text);
}
