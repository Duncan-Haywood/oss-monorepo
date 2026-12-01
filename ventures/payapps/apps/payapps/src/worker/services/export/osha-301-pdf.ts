// The OSHA 301 Injury and Illness Incident Report as a PDF (src/shared/osha-301.ts): every numbered
// field of OSHA's Form 301 (Rev. 04/2004) under the form's own numbers, labels and section titles, and
// the "Completed by" block, so the printout can stand as the equivalent form § 1904.29(b)(4)-(5)
// allow. Our layout, not OSHA's: one column, so long answers wrap and flow onto a second page.
//
// Two copies (§ 1904.35(b)(2)(v)): "full" for the employee, a former employee or their personal
// representative; "representative" for an authorized employee representative, which keeps only the
// "Information about the case" section (fields 10 to 18) and leaves out everything else, the
// employee's name included. Nothing is printed that was not entered, apart from the date printed.
import type { Osha301Dto } from "@shared/api/types";
import {
  ampm,
  OSHA_301_LABELS,
  OSHA_301_QUOTES,
  OSHA_301_SECTIONS,
  type Osha301Copy,
} from "@shared/osha-301";
import { fitText, PdfDocument, type PdfPage, wrapText } from "./pdf";

const W = 612;
const H = 792;
const M = 44;
const FOOTER_TOP = H - 46;
const LABEL = 7.5;
const VALUE = 9.5;

export const OSHA_301_PDF_NOTICE =
  "Prepared with PayApps from the case as entered, with every field of OSHA's Form 301 (Rev. 04/2004) " +
  "under its number. Whether a case is recordable is the employer's determination under 29 CFR 1904.";

export const OSHA_301_REPRESENTATIVE_NOTE =
  "Copy for an authorized employee representative: the information about the case only " +
  "(29 CFR 1904.35(b)(2)(v)(B)). The employee's name and every other field are left out.";

const yesNo = (v: boolean | null) => (v == null ? "" : v ? "Yes" : "No");
const place = (
  street: string | null,
  city: string | null,
  state: string | null,
  zip: string | null,
) =>
  [street, [city, [state, zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join(", ");

/** "osha-301-case-3-2026.pdf"; "-representative" for the case-only copy. */
export function osha301FileName(
  r: Pick<Osha301Dto, "caseNumber" | "occurredOn">,
  copy: Osha301Copy,
) {
  const n = r.caseNumber.replace(/[^A-Za-z0-9-]+/g, "-").slice(0, 20) || "case";
  return `osha-301-case-${n}-${r.occurredOn.slice(0, 4)}${copy === "representative" ? "-representative" : ""}.pdf`;
}

export function osha301Pdf(
  doc: { report: Osha301Dto; companyName: string; today: string },
  copy: Osha301Copy,
): Uint8Array {
  const r = doc.report;
  const f = r.fields;
  const pdf = new PdfDocument({ title: `OSHA 301 incident report: case ${r.caseNumber}` });
  const width = W - 2 * M;
  let page: PdfPage = pdf.addPage(W, H);
  let y = 0;

  const newPage = () => {
    page = pdf.addPage(W, H);
    page.text(
      M,
      40,
      fitText(
        `Injury and Illness Incident Report - case ${r.caseNumber} (continued)`,
        width,
        9,
        "bold",
      ),
      {
        size: 9,
        font: "bold",
      },
    );
    y = 62;
  };
  const ensure = (h: number) => {
    if (y + h > FOOTER_TOP - 8) newPage();
  };

  // Head: title, company, the form's confidentiality statement.
  page.text(M, 46, "Injury and Illness Incident Report", { size: 16, font: "bold" });
  page.text(M, 62, "Equivalent of OSHA's Form 301 (Rev. 04/2004)", { size: 9 });
  page.text(W - M, 46, fitText(doc.companyName, 220, 10, "bold"), {
    size: 10,
    font: "bold",
    align: "right",
  });
  page.text(W - M, 62, `Printed ${doc.today}`, { size: 8, align: "right" });
  y = 78;
  const attention = wrapText(`Attention: ${OSHA_301_QUOTES.confidential}`, width - 16, 7.5);
  page.rect(M, y, width, attention.length * 9.5 + 8, { stroke: true });
  attention.forEach((l, i) => {
    page.text(M + 8, y + 12 + i * 9.5, l, { size: 7.5 });
  });
  y += attention.length * 9.5 + 22;
  if (copy === "representative") {
    for (const l of wrapText(OSHA_301_REPRESENTATIVE_NOTE, width, 8.5, "bold")) {
      page.text(M, y, l, { size: 8.5, font: "bold" });
      y += 11;
    }
    y += 6;
  }

  const section = (title: string) => {
    ensure(40);
    y += 6;
    page.rect(M, y - 11, width, 15, { fill: 0.9 });
    page.text(M + 6, y, title, { size: 10, font: "bold" });
    y += 18;
  };
  /** A numbered field: its label, then its value wrapped (a blank line when nothing was entered). */
  const field = (n: number, label: string, value: string) => {
    const lines = value ? wrapText(value, width - 20, VALUE) : [];
    // The label and the first lines of the answer stay together (up to four lines, then it flows).
    ensure(16 + Math.min(Math.max(lines.length, 1), 4) * 12 + 4);
    page.text(M, y, `${n}) ${label}`, { size: LABEL, font: "bold" });
    y += 16;
    if (lines.length === 0) {
      page.line(M + 12, y + 2, W - M, y + 2, 0.3);
      y += 12;
    } else {
      for (const l of lines) {
        // A long answer may run past the page: continue it on the next one.
        if (y > FOOTER_TOP - 14) newPage();
        page.text(M + 12, y, l, { size: VALUE });
        y += 12;
      }
    }
    y += 4;
  };

  if (copy === "full") {
    section(OSHA_301_SECTIONS.employee);
    field(1, OSHA_301_LABELS[1], r.employeeName);
    field(
      2,
      "Street, city, state, ZIP",
      place(f.employeeStreet, f.employeeCity, f.employeeState, f.employeeZip),
    );
    field(3, OSHA_301_LABELS[3], f.dateOfBirth ?? "");
    field(4, OSHA_301_LABELS[4], f.dateHired ?? "");
    field(5, OSHA_301_LABELS[5], f.sex === "male" ? "Male" : f.sex === "female" ? "Female" : "");

    section(OSHA_301_SECTIONS.physician);
    field(6, OSHA_301_LABELS[6], f.physicianName ?? "");
    field(
      7,
      OSHA_301_LABELS[7],
      f.treatedAwayFromWorksite === false
        ? "Not given away from the worksite"
        : [f.facilityName, place(f.facilityStreet, f.facilityCity, f.facilityState, f.facilityZip)]
            .filter(Boolean)
            .join(", "),
    );
    field(8, OSHA_301_LABELS[8], yesNo(f.emergencyRoom));
    field(9, OSHA_301_LABELS[9], yesNo(f.hospitalizedOvernight));
  }

  section(OSHA_301_SECTIONS.case);
  field(10, OSHA_301_LABELS[10], r.caseNumber);
  field(11, OSHA_301_LABELS[11], r.occurredOn);
  field(12, `${OSHA_301_LABELS[12]} (HH:MM)`, ampm(f.timeBeganWork));
  field(
    13,
    `${OSHA_301_LABELS[13]} (HH:MM)`,
    f.timeCannotBeDetermined ? "Time cannot be determined" : ampm(f.timeOfEvent),
  );
  field(14, OSHA_301_LABELS[14], f.activityBefore ?? "");
  field(15, OSHA_301_LABELS[15], f.whatHappened ?? "");
  field(16, OSHA_301_LABELS[16], f.injuryOrIllness ?? "");
  field(17, OSHA_301_LABELS[17], f.objectOrSubstance ?? "");
  field(18, `${OSHA_301_LABELS[18]} Date of death`, f.dateOfDeath ?? "");

  if (copy === "full") {
    ensure(70);
    y += 8;
    page.line(M, y - 10, W - M, y - 10, 0.3);
    const col = width / 2;
    const pair = (x: number, label: string, value: string) => {
      page.text(x, y, label, { size: LABEL, font: "bold" });
      page.text(x, y + 13, fitText(value || "", col - 16, VALUE), { size: VALUE });
    };
    pair(M, "Completed by", f.completedBy ?? "");
    pair(M + col, "Title", f.completedTitle ?? "");
    y += 32;
    pair(M, "Phone", f.completedPhone ?? "");
    pair(M + col, "Date", f.completedOn ?? "");
  }

  pdf.pages.forEach((p, i) => {
    const fy = H - 24;
    p.line(M, fy - 12, W - M, fy - 12, 0.3);
    wrapText(OSHA_301_PDF_NOTICE, width - 110, 6.5).forEach((l, j) => {
      p.text(M, fy - 2 + j * 8, l, { size: 6.5 });
    });
    p.text(W - M, fy - 2, `OSHA 301 case ${r.caseNumber} - page ${i + 1}/${pdf.pages.length}`, {
      size: 6.5,
      align: "right",
    });
  });
  return pdf.toBytes();
}
