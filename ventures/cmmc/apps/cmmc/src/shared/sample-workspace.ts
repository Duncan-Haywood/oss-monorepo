// The sample workspace: a made-up 18-person CNC shop preparing for CMMC Level 1, so a shop that has
// just signed up can see a filled-in dashboard, requirement pages and SSP before typing its own.
// It is its own organization (organization.metadata = SAMPLE_ORG_METADATA), never mixed into a real
// one, and every name in it is invented. Pure data and checks; the worker writes it in one batch.
import { LEVEL1_REQUIREMENTS } from "./controls/level1";
import type { ImplementationStatus } from "./controls/scoring";

/** Stored in organization.metadata; the only thing that marks a sample. */
export const SAMPLE_ORG_METADATA = '{"sample":true}';

export const isSampleMetadata = (metadata: string | null | undefined): boolean => {
  if (!metadata) return false;
  try {
    const v = JSON.parse(metadata) as unknown;
    return typeof v === "object" && v !== null && (v as { sample?: unknown }).sample === true;
  } catch {
    return false;
  }
};

/** The Level 2 sample's marker: still `"sample":true`, so every check above and in SQL still matches. */
export const SAMPLE_ORG_METADATA_LEVEL2 = '{"sample":true,"level":2}';

/** Which sample a marker names: 1 (the original, no level stored), 2, or null for a real organization. */
export const sampleLevelOf = (metadata: string | null | undefined): 1 | 2 | null => {
  if (!isSampleMetadata(metadata)) return null;
  const v = JSON.parse(metadata as string) as { level?: unknown };
  return v.level === 2 ? 2 : 1;
};

export const SAMPLE_ORG_NAME = "Sample shop (made-up data)";

export const SAMPLE_PROFILE = {
  targetLevel: 1 as const,
  legalName: "Example Precision Machining LLC (sample)",
  cageCode: "",
  systemName: "SAMPLE: Example Precision Machining business network",
  systemDescription:
    "SAMPLE DATA, not a real company. An 18-person CNC job shop making machined brackets and housings " +
    "for two defense primes. Federal Contract Information arrives as purchase orders, drawings and " +
    "delivery schedules by email and the primes' supplier portals, and is kept in Microsoft 365 " +
    "(email, OneDrive) and the shop's job-tracking software.",
  boundaryDescription:
    "Office PCs (6), the front-office file server, the Microsoft 365 tenant and the job-tracking " +
    "software. The CNC machine controllers are on a separate shop-floor network with no internet " +
    "access and are outside this boundary.",
  environmentDescription:
    "One building with a front office and a shop floor. A managed firewall separates the office " +
    "network, the guest Wi-Fi and the shop-floor network.",
  connectionsDescription:
    "Microsoft 365, the two primes' supplier portals, the bank's website and the accountant's " +
    "file-sharing link. No remote access to the office network.",
  sspUpdateFrequency: "Every year, and after any change to the network or the primes' requirements",
  affirmingOfficial: "Sam Example, Owner (sample)",
};

export interface SampleRecord {
  controlId: string;
  status: ImplementationStatus;
  /** The implementation statement as a person would accept it; "" leaves it to be written. */
  statement: string;
  notes: string;
}

/**
 * One record per Level 1 requirement, left deliberately unfinished so the dashboard has work to
 * show: 11 implemented, 2 partially implemented, 1 not implemented, 1 not assessed.
 */
export const SAMPLE_RECORDS: readonly SampleRecord[] = [
  {
    controlId: "AC.L1-b.1.i",
    status: "implemented",
    statement:
      "Each employee signs in to Microsoft 365 and the office PCs with their own named account. " +
      "Accounts are created by the office manager on the hire date and disabled on the last day " +
      "(the onboarding and leaving checklists). Shared accounts are not used.",
    notes: "Sample: the user list is reviewed every quarter.",
  },
  {
    controlId: "AC.L1-b.1.ii",
    status: "implemented",
    statement:
      "Only the owner and the office manager are administrators. Everyone else has a standard " +
      "account; the job-tracking software gives machinists the 'shop floor' role, which cannot " +
      "change prices or customers.",
    notes: "",
  },
  {
    controlId: "AC.L1-b.1.iii",
    status: "partially_implemented",
    statement:
      "Company data is kept in Microsoft 365 and opened on company PCs. Personal email and USB " +
      "drives are not to be used for customer drawings (employee handbook).",
    notes:
      "Sample gap: two estimators open drawings on personal phones. Next step: turn on the " +
      "Microsoft 365 rule that blocks downloads to unmanaged devices.",
  },
  {
    controlId: "AC.L1-b.1.iv",
    status: "implemented",
    statement:
      "Only the owner posts to the company website and LinkedIn page. Posts are checked so no " +
      "customer drawing, part number or schedule is shown.",
    notes: "",
  },
  {
    controlId: "IA.L1-b.1.v",
    status: "implemented",
    statement:
      "Users are identified by their named Microsoft 365 account. PCs and the file server are " +
      "listed in the IT inventory spreadsheet with their asset tag.",
    notes: "",
  },
  {
    controlId: "IA.L1-b.1.vi",
    status: "implemented",
    statement:
      "Microsoft 365 requires a password and the authenticator app for every user. Default " +
      "passwords on the firewall and the printers were changed at installation.",
    notes: "",
  },
  {
    controlId: "MP.L1-b.1.vii",
    status: "not_implemented",
    statement: "",
    notes:
      "Sample gap: old PC hard drives are kept in a drawer. Next step: have them shredded by a " +
      "vendor that gives a certificate of destruction, and keep the certificate as evidence.",
  },
  {
    controlId: "PE.L1-b.1.viii",
    status: "implemented",
    statement:
      "The office and server closet are locked outside business hours. The server closet key is " +
      "held by the owner and the office manager.",
    notes: "",
  },
  {
    controlId: "PE.L1-b.1.ix",
    status: "partially_implemented",
    statement:
      "Visitors sign in at the front desk and are escorted on the shop floor. Door keys are " +
      "listed on the key log.",
    notes:
      "Sample gap: the visitor log is a paper notebook that is not kept. Next step: keep it for a " +
      "year and add the door-key list to the yearly review.",
  },
  {
    controlId: "SC.L1-b.1.x",
    status: "implemented",
    statement:
      "A managed firewall sits between the office network and the internet and blocks inbound " +
      "connections. The managed service provider reviews its alerts weekly.",
    notes: "",
  },
  {
    controlId: "SC.L1-b.1.xi",
    status: "implemented",
    statement:
      "The website is hosted by a web host, not in the building. Guest Wi-Fi is a separate network " +
      "on the firewall with no route to the office network.",
    notes: "",
  },
  {
    controlId: "SI.L1-b.1.xii",
    status: "implemented",
    statement:
      "Windows and Microsoft 365 updates install automatically; the managed service provider " +
      "checks monthly that every PC is current and applies firewall updates.",
    notes: "",
  },
  {
    controlId: "SI.L1-b.1.xiii",
    status: "implemented",
    statement: "Microsoft Defender antivirus is on for every office PC and the file server.",
    notes: "",
  },
  {
    controlId: "SI.L1-b.1.xiv",
    status: "implemented",
    statement: "Defender updates its signatures automatically; the monthly check confirms it.",
    notes: "",
  },
  {
    controlId: "SI.L1-b.1.xv",
    status: "not_assessed",
    statement: "",
    notes: "Sample: not looked at yet. Check that Defender's weekly scan is scheduled on every PC.",
  },
];

/** Every Level 1 requirement once and nothing else; a test pins it so the library and sample agree. */
export function sampleCoversLevel1(records: readonly SampleRecord[] = SAMPLE_RECORDS): boolean {
  const want = LEVEL1_REQUIREMENTS.map((r) => r.id).sort();
  const got = records.map((r) => r.controlId).sort();
  return want.length === got.length && want.every((id, i) => id === got[i]);
}
