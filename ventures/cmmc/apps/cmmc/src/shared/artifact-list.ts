// The artifact hash list a Level 2 certification assessment asks the shop for, built from the
// evidence files already in the workspace. Every upload's SHA-256 is computed when it arrives
// (services/evidence), so the list is a read, never a re-hash.
//
// 32 CFR 170.17(c)(4), read on the eCFR versioner API (2026-11-01 point in time) on 2026-11-29:
// the OSC "must hash the artifact files using a NIST-approved hashing algorithm" and "must provide
// the C3PAO with a list of the artifact names, the return value of the hashing algorithm, and the
// hashing algorithm for upload into the CMMC instantiation of eMASS". The same paragraph keeps the
// hashed artifacts "for six (6) years from the CMMC Status Date"; 170.16(c)(4) asks the same
// retention of a Level 2 self-assessment. SHA-256 is specified in FIPS 180-4.
//
// Pure: the route passes the rows and the CMMC Status Dates the affirmations page recorded.

import { addDays, addYears } from "./affirmation";

export const ARTIFACT_HASH_ALGORITHM = "SHA-256";
export const ARTIFACT_RETENTION_YEARS = 6;

export const ARTIFACT_RULE_QUOTES = [
  "must hash the artifact files using a NIST-approved hashing algorithm",
  "a list of the artifact names, the return value of the hashing algorithm, and the hashing algorithm",
  "must be retained by the OSC for six (6) years from the CMMC Status Date",
] as const;

export interface ArtifactRow {
  fileName: string;
  title: string;
  controlId: string | null;
  sizeBytes: number;
  sha256: string;
  /** When the file was uploaded or its hash recorded (ISO 8601 or a Date). */
  createdAt: string | Date;
  /**
   * Set when the file stays on the shop's own systems and only its hash was recorded here (a
   * kept artifact): where it is kept, possibly "". Absent or null for a file uploaded here.
   */
  keptAt?: string | null;
  /** Other requirements the file is linked to (control_evidence_link), beside `controlId`. */
  linkedControlIds?: readonly string[];
}

/** Every requirement a file is evidence for, uploaded-to first, joined with "; ". */
export function requirementsCell(row: Pick<ArtifactRow, "controlId" | "linkedControlIds">): string {
  const ids = [row.controlId, ...(row.linkedControlIds ?? [])].filter((id): id is string => !!id);
  return [...new Set(ids)].join("; ");
}

/** SHA-256 as 64 lowercase hex characters, the form every hash on the list takes. */
export const SHA256_HEX = /^[0-9a-f]{64}$/;

/** Where the file is, for the list: uploads are in the workspace, kept artifacts where the shop says. */
export function whereKept(row: Pick<ArtifactRow, "keptAt">): string {
  if (row.keptAt == null) return "Uploaded to this workspace";
  const at = row.keptAt.trim();
  return at ? `Kept on your systems: ${at}` : "Kept on your systems";
}

export interface ArtifactLine extends ArtifactRow {
  uploadedOn: string;
  /** YYYY-MM-DD, or null when no recorded assessment came after the upload. */
  keepUntil: string | null;
  notes: string[];
}

const day = (v: string | Date) => (typeof v === "string" ? v : v.toISOString()).slice(0, 10);

/**
 * Six years from a CMMC Status Date. A status date of February 29 keeps the file to March 1, a
 * day longer rather than a day short (the opposite of the reminders' rounding in addYears, since
 * here the safe error is keeping a file too long).
 */
export function retentionEnd(statusDate: string): string {
  const end = addYears(statusDate, ARTIFACT_RETENTION_YEARS);
  return statusDate.endsWith("-02-29") ? addDays(end, 1) : end;
}

/**
 * One line per evidence file, oldest first. `statusDates` are the CMMC Status Dates recorded on
 * the affirmations page. A file may be evidence for every assessment after its upload, so it is
 * kept six years from the latest status date on or after the day it was uploaded; a file uploaded
 * after the last recorded assessment has no date yet.
 */
export function artifactLines(
  rows: readonly ArtifactRow[],
  statusDates: readonly string[],
): ArtifactLine[] {
  const latest = [...statusDates].sort().at(-1) ?? null;
  const sorted = [...rows].sort((a, b) =>
    day(a.createdAt) === day(b.createdAt)
      ? a.fileName.localeCompare(b.fileName)
      : day(a.createdAt) < day(b.createdAt)
        ? -1
        : 1,
  );
  const byName = new Map<string, ArtifactRow[]>();
  const byHash = new Map<string, ArtifactRow[]>();
  for (const r of sorted) {
    const name = r.fileName.toLowerCase();
    byName.set(name, [...(byName.get(name) ?? []), r]);
    byHash.set(r.sha256, [...(byHash.get(r.sha256) ?? []), r]);
  }
  return sorted.map((r) => {
    const uploadedOn = day(r.createdAt);
    const notes: string[] = [];
    const sameName = (byName.get(r.fileName.toLowerCase()) ?? []).filter(
      (o) => o !== r && o.sha256 !== r.sha256,
    );
    if (sameName.length > 0)
      notes.push(
        "Another artifact has this file name with different contents: rename one so each name on the list means one file.",
      );
    const sameHash = (byHash.get(r.sha256) ?? []).filter((o) => o !== r);
    const sameHashOtherName = sameHash.filter((o) => o.fileName !== r.fileName);
    if (sameHashOtherName.length > 0)
      notes.push(`Same contents as ${sameHashOtherName.map((o) => o.fileName).join(", ")}.`);
    else if (sameHash.length > 0) notes.push("Listed more than once with the same contents.");
    return {
      ...r,
      uploadedOn,
      keepUntil: latest && latest >= uploadedOn ? retentionEnd(latest) : null,
      notes,
    };
  });
}

const csvCell = (v: string) => {
  // A cell that a spreadsheet would read as a formula is prefixed with an apostrophe.
  const guarded = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};

export const ARTIFACT_CSV_HEADER = [
  "Artifact name",
  "Hash value",
  "Hashing algorithm",
  "Requirement",
  "Title",
  "Size (bytes)",
  "Added",
  "Keep until",
  "Where the file is",
  "Notes",
] as const;

/** The list as CSV: the three columns 170.17(c)(4) names first, then what the shop needs. */
export function artifactListCsv(lines: readonly ArtifactLine[]): string {
  const body = lines.map((l) => [
    l.fileName,
    l.sha256,
    ARTIFACT_HASH_ALGORITHM,
    requirementsCell(l),
    l.title === l.fileName ? "" : l.title,
    String(l.sizeBytes),
    l.uploadedOn,
    l.keepUntil ?? "",
    whereKept(l),
    l.notes.join(" "),
  ]);
  return `${[[...ARTIFACT_CSV_HEADER], ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/**
 * The same list in the format `sha256sum -c` reads (hash, two spaces, name), so the copies the
 * shop keeps on its own drive can be checked against what was uploaded. One line per distinct
 * name and contents. File names never hold a newline or a backslash (safeFileName replaces
 * control characters and keeps only the last path segment), so no escaping is needed.
 */
export function artifactManifest(lines: readonly ArtifactLine[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const l of lines) {
    const line = `${l.sha256}  ${l.fileName}`;
    if (seen.has(line)) continue;
    seen.add(line);
    out.push(line);
  }
  return out.length ? `${out.join("\n")}\n` : "";
}
