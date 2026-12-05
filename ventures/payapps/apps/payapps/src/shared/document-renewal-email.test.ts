import { describe, expect, it } from "vitest";
import {
  canEmailDocument,
  documentRenewalEmails,
  documentRenewed,
  pendingRenewalEmails,
  type RenewalEmailDocument,
} from "./document-renewal-email";
import type { RenewalEmailJob } from "./insurance-renewal-email";

const doc = (over: Partial<RenewalEmailDocument> = {}): RenewalEmailDocument => ({
  id: "new",
  kind: "contractor_license",
  label: null,
  issuer: "CSLB",
  jurisdiction: "CA",
  classification: "C-10 Electrical",
  number: "1048213",
  effectiveOn: "2026-12-01",
  expiresOn: "2028-11-30",
  archived: false,
  holders: [],
  ...over,
});

const h = (projectId: string, projectName: string, gcName: string) => ({
  projectId,
  projectName,
  gcName,
  sentOn: null,
});

const jobs: RenewalEmailJob[] = [
  {
    id: "p1",
    name: "Elm St Clinic",
    number: "2041",
    gcPmName: "Dana Ruiz",
    gcPmEmail: "dana@peak.example",
  },
  { id: "p2", name: "Annex", number: null, gcPmName: "Dana Ruiz", gcPmEmail: "Dana@peak.example" },
  { id: "p3", name: "School", number: null, gcPmName: null, gcPmEmail: null },
];

const old = doc({
  id: "old",
  number: "1048213",
  effectiveOn: "2024-12-01",
  expiresOn: "2026-11-30",
  archived: true,
  holders: [
    h("p1", "Elm St Clinic", "Peak GC"),
    h("p2", "Annex", "Peak GC"),
    h("p3", "School", "Sierra Builders"),
  ],
});
const from = { name: "Sam Ortiz", company: "Ortiz Electric" };
const today = "2026-12-02";

describe("documentRenewed", () => {
  it("finds the older held document of the same kind and place, archived or expiring first", () => {
    const d = doc();
    expect(documentRenewed(d, [d, old])?.id).toBe("old");
    const stillActive = { ...old, archived: false };
    expect(documentRenewed(d, [d, stillActive])?.id).toBe("old");
    expect(documentRenewed(d, [d, { ...old, jurisdiction: "ca " }])?.id).toBe("old");
    expect(documentRenewed(d, [d, { ...old, jurisdiction: "NV" }])).toBeNull();
    expect(documentRenewed(d, [d, { ...old, kind: "business_license" }])).toBeNull();
    expect(documentRenewed(d, [d, { ...old, holders: [] }])).toBeNull();
    // An active document expiring later is the renewal of this one, not the other way round.
    expect(
      documentRenewed(d, [d, { ...old, archived: false, expiresOn: "2029-01-01" }]),
    ).toBeNull();
    expect(documentRenewed({ ...d, archived: true }, [d, old])).toBeNull();
  });

  it("treats an undated active document as the newer one", () => {
    const w9 = doc({ kind: "w9", jurisdiction: null, expiresOn: null, number: null });
    const oldW9 = {
      ...w9,
      id: "w9-old",
      archived: false,
      expiresOn: "2026-01-01",
      holders: old.holders,
    };
    expect(documentRenewed(w9, [w9, oldW9])?.id).toBe("w9-old");
    expect(documentRenewed(oldW9, [w9, oldW9])).toBeNull();
  });
});

describe("canEmailDocument", () => {
  it("offers a draft on an active unexpired document someone holds or that renews one", () => {
    const d = doc();
    expect(canEmailDocument(d, [d, old], today)).toBe(true);
    expect(canEmailDocument(d, [d], today)).toBe(false);
    expect(canEmailDocument(doc({ holders: old.holders }), [], today)).toBe(true);
    expect(canEmailDocument(doc({ holders: old.holders, expiresOn: today }), [], today)).toBe(
      false,
    );
    expect(canEmailDocument(old, [old], today)).toBe(false);
    expect(canEmailDocument(doc({ expiresOn: null, holders: old.holders }), [], today)).toBe(true);
  });
});

describe("documentRenewalEmails", () => {
  it("drafts one renewal email a GC, addressed to the PM its jobs agree on", () => {
    const d = doc();
    const emails = documentRenewalEmails(d, [d, old], jobs, from, today);
    expect(emails.map((e) => e.gcName)).toEqual(["Peak GC", "Sierra Builders"]);
    const [peak, sierra] = emails;
    expect(peak?.kind).toBe("renewal");
    expect(peak?.to).toBe("dana@peak.example");
    expect(peak?.projectIds).toEqual(["p1", "p2"]);
    expect(peak?.subject).toBe("Renewed Contractor's license (CA): Ortiz Electric, to 2028-11-30");
    expect(peak?.body).toBe(
      [
        "Hello Dana Ruiz,",
        "",
        "Our Contractor's license (CA) has been renewed. The copy you hold for us expired 2026-11-30. Please replace your copy with the renewed one for these jobs:",
        "- Annex",
        "- Elm St Clinic (#2041)",
        "",
        "Document: Contractor's license (CA)",
        "Classification: C-10 Electrical",
        "License number: 1048213",
        "Issued by: CSLB",
        "Dated: 2026-12-01",
        "Expires: 2028-11-30",
        "",
        "If you need anything else for your subcontractor file, let me know.",
        "",
        "Thank you,",
        "Sam Ortiz",
        "Ortiz Electric",
      ].join("\n"),
    );
    expect(sierra?.to).toBeNull();
    expect(sierra?.body.startsWith("Hello Sierra Builders project team,")).toBe(true);
    expect(sierra?.body).toContain("for this job:\n- School\n");
  });

  it("says 'expires' while the old copy has not lapsed, and asks to keep one with no predecessor", () => {
    const d = doc();
    const early = documentRenewalEmails(d, [d, old], jobs, from, "2026-11-20");
    expect(early[0]?.body).toContain("The copy you hold for us expires 2026-11-30.");
    const held = doc({ holders: [h("p3", "School", "Sierra Builders")] });
    const [current] = documentRenewalEmails(held, [held], jobs, from, today);
    expect(current?.kind).toBe("current");
    expect(current?.subject).toBe("Contractor's license (CA): Ortiz Electric, to 2028-11-30");
    expect(current?.body).toContain(
      "Please keep our current Contractor's license (CA) on file for this job:",
    );
  });

  it("names no tax ID on a W-9 and offers another way to send it", () => {
    const w9 = doc({
      kind: "w9",
      jurisdiction: null,
      classification: null,
      number: "should never print",
      issuer: "Peak GC",
      effectiveOn: "2026-12-01",
      expiresOn: null,
    });
    const oldW9 = {
      ...w9,
      id: "w9-old",
      archived: true,
      effectiveOn: "2023-01-10",
      holders: old.holders,
    };
    const [e] = documentRenewalEmails(w9, [w9, oldW9], jobs, from, today);
    expect(e?.subject).toBe("Updated W-9: Ortiz Electric");
    expect(e?.body).toContain("We have an updated W-9. Please replace the one you hold for us");
    expect(e?.body).toContain("Signed: 2026-12-01");
    expect(e?.body).not.toContain("should never print");
    expect(e?.body).not.toContain("Given to");
    expect(e?.body).not.toContain("No expiry date");
    expect(e?.body).toContain("secure upload or your vendor portal");
  });

  it("drafts nothing for an expired, archived or unheld document, and fills blanks when unnamed", () => {
    expect(documentRenewalEmails(old, [old], jobs, from, today)).toEqual([]);
    expect(documentRenewalEmails(doc(), [doc()], jobs, from, today)).toEqual([]);
    const held = doc({ holders: [h("gone", "Old job", "Peak GC")] });
    const [e] = documentRenewalEmails(held, [held], [], { name: " ", company: "" }, today);
    expect(e?.body).toContain("- Old job");
    expect(e?.body.endsWith("[your name]\n[your company]")).toBe(true);
    expect(e?.subject).toContain("[your company]");
  });

  it("writes 'No expiry date' for an undated bonding letter and its capacity line", () => {
    const bond = doc({
      kind: "bonding_letter",
      jurisdiction: null,
      classification: null,
      number: "$2M / $5M",
      issuer: "Granite Surety",
      expiresOn: null,
      holders: [h("p3", "School", "Sierra Builders")],
    });
    const [e] = documentRenewalEmails(bond, [bond], jobs, from, today);
    expect(e?.body).toContain("Single / aggregate capacity: $2M / $5M");
    expect(e?.body).toContain("Surety: Granite Surety");
    expect(e?.body).toContain("No expiry date");
    expect(e?.subject).toBe("Bonding letter: Ortiz Electric");
  });
});

describe("pendingRenewalEmails", () => {
  const bond = doc({
    id: "bond",
    kind: "bonding_letter",
    jurisdiction: null,
    classification: null,
    number: "$2M / $5M",
    issuer: "Granite Surety",
    effectiveOn: "2026-11-15",
    expiresOn: "2027-11-15",
  });
  const oldBond = {
    ...bond,
    id: "bond-old",
    archived: true,
    effectiveOn: "2025-11-15",
    expiresOn: "2026-11-15",
    holders: [h("p1", "Elm St Clinic", "Peak GC")],
  };

  it("sends each GC one email naming every renewed document it still needs", () => {
    const license = doc();
    const all = [license, old, bond, oldBond];
    const emails = pendingRenewalEmails(all, jobs, from, today);
    expect(emails.map((e) => e.gcName)).toEqual(["Peak GC", "Sierra Builders"]);
    const [peak, sierra] = emails;
    expect(peak?.to).toBe("dana@peak.example");
    expect(peak?.projectIds).toEqual(["p1", "p2"]);
    expect(peak?.documents).toEqual([
      { id: "bond", name: "Bonding letter", projectIds: ["p1"] },
      { id: "new", name: "Contractor's license (CA)", projectIds: ["p1", "p2"] },
    ]);
    expect(peak?.subject).toBe(
      "Renewed documents: Ortiz Electric (Bonding letter, Contractor's license (CA))",
    );
    expect(peak?.body).toBe(
      [
        "Hello Dana Ruiz,",
        "",
        "We have renewed 2 of the documents you hold for us. Please replace your copies with the ones below:",
        "",
        "Document: Bonding letter",
        "Single / aggregate capacity: $2M / $5M",
        "Surety: Granite Surety",
        "Dated: 2026-11-15",
        "Expires: 2027-11-15",
        "The copy you hold expired 2026-11-15.",
        "For:",
        "- Elm St Clinic (#2041)",
        "",
        "Document: Contractor's license (CA)",
        "Classification: C-10 Electrical",
        "License number: 1048213",
        "Issued by: CSLB",
        "Dated: 2026-12-01",
        "Expires: 2028-11-30",
        "The copy you hold expired 2026-11-30.",
        "For:",
        "- Annex",
        "- Elm St Clinic (#2041)",
        "",
        "If you need anything else for your subcontractor file, let me know.",
        "",
        "Thank you,",
        "Sam Ortiz",
        "Ortiz Electric",
      ].join("\n"),
    );
    // One document for Sierra: the single-document subject and opening.
    expect(sierra?.documents.map((d) => d.id)).toEqual(["new"]);
    expect(sierra?.subject).toBe(
      "Renewed Contractor's license (CA): Ortiz Electric, to 2028-11-30",
    );
    expect(sierra?.body).toContain("Our Contractor's license (CA) has been renewed.");
    expect(sierra?.body.startsWith("Hello Sierra Builders project team,")).toBe(true);
  });

  it("leaves out the jobs already recorded on the renewal, and a GC with none left", () => {
    const license = doc({ holders: [h("p3", "School", "Sierra Builders")] });
    const partly = {
      ...license,
      holders: [...license.holders, h("p1", "Elm St Clinic", "Peak GC")],
    };
    const emails = pendingRenewalEmails([partly, old], jobs, from, today);
    expect(emails.map((e) => e.gcName)).toEqual(["Peak GC"]);
    expect(emails[0]?.documents[0]?.projectIds).toEqual(["p2"]);
    const done = { ...partly, holders: [...partly.holders, h("p2", "Annex", "Peak GC")] };
    expect(pendingRenewalEmails([done, old], jobs, from, today)).toEqual([]);
  });

  it("skips expired, archived and first-time documents, and words a W-9 without its number", () => {
    // No predecessor: nothing is a renewal, so nothing is pending.
    expect(pendingRenewalEmails([doc({ holders: old.holders })], jobs, from, today)).toEqual([]);
    // The renewal itself expired: the contractor has to get a newer one first.
    expect(pendingRenewalEmails([doc({ expiresOn: today }), old], jobs, from, today)).toEqual([]);
    const w9 = doc({
      id: "w9",
      kind: "w9",
      jurisdiction: null,
      classification: null,
      number: "should never print",
      expiresOn: null,
    });
    const oldW9 = {
      ...w9,
      id: "w9-old",
      archived: true,
      holders: [h("p3", "School", "Sierra Builders")],
    };
    const [only] = pendingRenewalEmails([w9, oldW9], jobs, from, today);
    expect(only?.subject).toBe("Updated W-9: Ortiz Electric");
    expect(only?.body).not.toContain("should never print");
    expect(only?.body).toContain("secure upload or your vendor portal");
    const [both] = pendingRenewalEmails([w9, oldW9, doc(), old], jobs, from, today).filter(
      (e) => e.gcName === "Sierra Builders",
    );
    expect(both?.documents.map((d) => d.id)).toEqual(["new", "w9"]);
    expect(both?.body).toContain("secure upload or your vendor portal");
  });
});
