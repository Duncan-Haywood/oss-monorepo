import { describe, expect, it } from "vitest";
import {
  ARTIFACT_CSV_HEADER,
  type ArtifactRow,
  artifactLines,
  artifactListCsv,
  artifactManifest,
  retentionEnd,
} from "./artifact-list";

const H1 = "a".repeat(64);
const H2 = "b".repeat(64);
const H3 = "c".repeat(64);

const row = (over: Partial<ArtifactRow> = {}): ArtifactRow => ({
  fileName: "mfa-config.pdf",
  title: "mfa-config.pdf",
  controlId: "3.5.3",
  sizeBytes: 1200,
  sha256: H1,
  createdAt: "2026-03-01T10:00:00.000Z",
  ...over,
});

describe("retentionEnd", () => {
  it("is six years from the status date", () => {
    expect(retentionEnd("2026-05-15")).toBe("2032-05-15");
  });
  it("keeps a February 29 file to March 1, never a day short", () => {
    expect(retentionEnd("2028-02-29")).toBe("2034-03-01");
  });
});

describe("artifactLines", () => {
  it("dates each file from the latest status date on or after its upload", () => {
    const lines = artifactLines(
      [row(), row({ fileName: "late.pdf", sha256: H2, createdAt: "2026-09-01T00:00:00Z" })],
      ["2026-04-01", "2026-06-30"],
    );
    expect(lines.map((l) => [l.fileName, l.keepUntil])).toEqual([
      ["mfa-config.pdf", "2032-06-30"],
      ["late.pdf", null],
    ]);
  });

  it("counts a file uploaded on the status date itself", () => {
    const [l] = artifactLines([row({ createdAt: "2026-06-30T23:00:00Z" })], ["2026-06-30"]);
    expect(l?.keepUntil).toBe("2032-06-30");
  });

  it("has no date without a recorded assessment", () => {
    expect(artifactLines([row()], [])[0]?.keepUntil).toBeNull();
  });

  it("sorts oldest first, then by name", () => {
    const lines = artifactLines(
      [
        row({ fileName: "b.pdf", sha256: H2, createdAt: "2026-02-01T00:00:00Z" }),
        row({ fileName: "a.pdf", sha256: H3, createdAt: "2026-02-01T09:00:00Z" }),
        row({ fileName: "z.pdf", createdAt: "2026-01-01T00:00:00Z" }),
      ],
      [],
    );
    expect(lines.map((l) => l.fileName)).toEqual(["z.pdf", "a.pdf", "b.pdf"]);
  });

  it("flags one name for two different files, ignoring case", () => {
    const lines = artifactLines(
      [row({ fileName: "Policy.pdf" }), row({ fileName: "policy.pdf", sha256: H2 })],
      [],
    );
    expect(lines.every((l) => l.notes.some((n) => n.includes("rename one")))).toBe(true);
  });

  it("names the other file when the contents are the same", () => {
    const lines = artifactLines([row(), row({ fileName: "copy.pdf" })], []);
    expect(lines.find((l) => l.fileName === "copy.pdf")?.notes).toEqual([
      "Same contents as mfa-config.pdf.",
    ]);
  });

  it("notes the same file uploaded twice without calling it a name clash", () => {
    const lines = artifactLines([row(), row({ createdAt: "2026-03-02T00:00:00Z" })], []);
    expect(lines[0]?.notes).toEqual(["Listed more than once with the same contents."]);
  });
});

describe("artifactListCsv", () => {
  it("puts name, hash and algorithm first", () => {
    const csv = artifactListCsv(artifactLines([row({ title: "MFA settings" })], ["2026-04-01"]));
    const [head, first] = csv.trimEnd().split("\r\n");
    expect(head).toBe(ARTIFACT_CSV_HEADER.join(","));
    expect(first).toBe(
      `mfa-config.pdf,${H1},SHA-256,3.5.3,MFA settings,1200,2026-03-01,2032-04-01,Uploaded to this workspace,`,
    );
  });

  it("neutralises a name a spreadsheet would read as a formula", () => {
    const csv = artifactListCsv(artifactLines([row({ fileName: "=HYPERLINK(x).pdf" })], []));
    expect(csv).toContain("'=HYPERLINK(x).pdf");
  });

  it("quotes a name with a comma", () => {
    const csv = artifactListCsv(artifactLines([row({ fileName: "a, b.pdf" })], []));
    expect(csv).toContain('"a, b.pdf"');
  });

  it("says where a kept artifact is, and lists it beside the uploads", () => {
    const csv = artifactListCsv(
      artifactLines(
        [
          row(),
          row({
            fileName: "drawing-1042.pdf",
            title: "drawing-1042.pdf",
            sha256: H2,
            keptAt: "Engineering server",
          }),
          row({ fileName: "ssp-cui.docx", sha256: H3, keptAt: "" }),
        ],
        ["2026-04-01"],
      ),
    );
    expect(csv).toContain(
      `drawing-1042.pdf,${H2},SHA-256,3.5.3,,1200,2026-03-01,2032-04-01,Kept on your systems: Engineering server,`,
    );
    expect(csv).toContain(",Kept on your systems,\r\n");
    expect(csv).toContain(",Uploaded to this workspace,");
  });

  it("is just the header with no files", () => {
    expect(artifactListCsv([])).toBe(`${ARTIFACT_CSV_HEADER.join(",")}\r\n`);
  });
});

describe("artifactManifest", () => {
  it("writes the sha256sum -c format, one line per name and contents", () => {
    const lines = artifactLines(
      [
        row(),
        row({ createdAt: "2026-03-02T00:00:00Z" }),
        row({ fileName: "b.pdf", sha256: H2, createdAt: "2026-04-01T00:00:00Z" }),
      ],
      [],
    );
    expect(artifactManifest(lines)).toBe(`${H1}  mfa-config.pdf\n${H2}  b.pdf\n`);
  });
  it("is empty with no files", () => {
    expect(artifactManifest([])).toBe("");
  });
});
