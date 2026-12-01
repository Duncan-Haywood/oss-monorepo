import { allForms, noticeForms, txLienAffidavit, US_STATES } from "@lien-waivers";
import { describe, expect, it } from "vitest";
import { updateCompanySchema } from "./api/schemas";
import {
  COMPANY_CONTACT_KEYS,
  cleanAddress,
  companyContactPrefill,
  nameAddressPhone,
  nameAndAddress,
} from "./company-contact";

const saved = {
  name: "Test Mechanical",
  mailingAddress: "  12 Shop Rd \r\n\n Lansing, MI 48906  ",
  phone: " 517-555-0100 ",
};
const blank = { name: "Test Mechanical", mailingAddress: null, phone: null };

describe("the company's address and phone on the forms", () => {
  it("cleans the typed address into trimmed lines", () => {
    expect(cleanAddress(saved.mailingAddress)).toBe("12 Shop Rd\nLansing, MI 48906");
    expect(cleanAddress("   \n ")).toBe("");
    expect(cleanAddress(null)).toBe("");
  });

  it("fills every address and telephone blank once saved", () => {
    expect(companyContactPrefill(saved)).toEqual({
      claimantAddress: "12 Shop Rd\nLansing, MI 48906",
      lienorAddress: "12 Shop Rd\nLansing, MI 48906",
      signerAddress: "12 Shop Rd\nLansing, MI 48906",
      claimantPhone: "517-555-0100",
      signerPhone: "517-555-0100",
    });
    expect(Object.keys(companyContactPrefill(saved)).sort()).toEqual(
      [...COMPANY_CONTACT_KEYS].sort(),
    );
  });

  it("leaves the blanks to the form until something is saved", () => {
    expect(companyContactPrefill(blank)).toEqual({});
    expect(companyContactPrefill({ ...blank, mailingAddress: " \n " })).toEqual({});
    expect(nameAndAddress(blank)).toBe("Test Mechanical");
    expect(nameAddressPhone(blank)).toBe("Test Mechanical");
  });

  it("writes name, address and phone one per line where a form asks them in one blank", () => {
    expect(nameAndAddress(saved)).toBe("Test Mechanical\n12 Shop Rd\nLansing, MI 48906");
    expect(nameAddressPhone(saved)).toBe(
      "Test Mechanical\n12 Shop Rd\nLansing, MI 48906\nTel. 517-555-0100",
    );
    expect(nameAddressPhone({ ...saved, mailingAddress: null })).toBe(
      "Test Mechanical\nTel. 517-555-0100",
    );
  });

  // A renamed field in packages/lien-waivers would silently stop the prefill: each key must still
  // be a field on some state's waiver or notice.
  it("uses field names the forms still have", () => {
    const keys = new Set<string>();
    for (const s of US_STATES) {
      for (const f of allForms(s)) for (const fl of f.fields) keys.add(fl.key);
      for (const n of noticeForms(s)) for (const fl of n.fields) keys.add(fl.key);
    }
    for (const k of COMPANY_CONTACT_KEYS) expect(keys, k).toContain(k);
    // The one-blank fields: Wyoming's contact, California's "Your company", Texas' affidavit.
    expect(keys).toContain("claimantContact");
    expect(keys).toContain("claimant");
    expect(txLienAffidavit({ retainage: false }).fields.map((f) => f.key)).toContain("claimant");
  });

  it("accepts a blank to clear and refuses an overlong value", () => {
    expect(updateCompanySchema.parse({ mailingAddress: "", phone: " 555 " })).toEqual({
      mailingAddress: "",
      phone: "555",
    });
    expect(updateCompanySchema.parse({})).toEqual({});
    expect(updateCompanySchema.safeParse({ mailingAddress: "x".repeat(301) }).success).toBe(false);
    expect(updateCompanySchema.safeParse({ phone: "1".repeat(41) }).success).toBe(false);
  });
});
