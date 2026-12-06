// The OSHA 300A annual summary as a page to certify and post, laid out like OSHA's Form 300A: the
// log's column totals on the left (cases G to J, days K and L, types M1 to M6, the letters of the
// 300 Log's columns), the establishment, employment and certification on the right. Part 1904
// allows "equivalent forms" (§ 1904.29(a)): "one that has the same information, is as readable and
// understandable, and is completed using the same instructions as the OSHA form it replaces"
// (§ 1904.29(b)(4)). The information is § 1904.32(b)(2)'s list; the certification sentence is
// § 1904.32(b)(3)'s, in the first person. It is our own drawing, with no seal or agency mark, and
// it says it is prepared with PayApps.
//
// No employee's name or case detail is printed: the 300A carries totals only, which is why it can be
// posted. Nothing is printed that was not entered, apart from the totals computed from the log and
// the industry title looked up from the NAICS code. While § 1904.32(b)(2)'s facts or the executive's
// certification are missing, the page is marked as a draft and lists what is missing, so an
// incomplete summary is not posted by mistake. PayApps files nothing with OSHA.
import type { OshaLogDto } from "@shared/api/types";
import { OSHA_CASE_TYPE_LABELS, OSHA_CASE_TYPES } from "@shared/osha-log";
import { fitText, PdfDocument, type PdfPage, wrapText } from "./pdf";

const W = 792;
const H = 612;
const M = 36;

/** 2022 NAICS titles of construction's sector and subsectors (census.gov/naics). */
const NAICS_TITLES: Record<string, string> = {
  "23": "Construction",
  "236": "Construction of Buildings",
  "237": "Heavy and Civil Engineering Construction",
  "238": "Specialty Trade Contractors",
};

/** The industry description for a construction NAICS code, by its longest known prefix; else "". */
export function industryDescription(naics: string | null): string {
  const code = (naics ?? "").trim();
  if (!/^\d{2,6}$/.test(code)) return "";
  return NAICS_TITLES[code.slice(0, 3)] ?? NAICS_TITLES[code.slice(0, 2)] ?? "";
}

export const OSHA_300A_CERTIFICATION =
  "I certify that I have examined the OSHA 300 Log and that I reasonably believe, based on my " +
  "knowledge of the process by which the information was recorded, that this annual summary is " +
  "correct and complete.";

export const OSHA_300A_NOTICE =
  "Prepared with PayApps from the OSHA 300 Log as entered, as an equivalent of OSHA's Form 300A " +
  "(29 CFR 1904.29(a), (b)(4)). Whether a case is recordable is the employer's judgment. PayApps " +
  "does not file this summary or any record with OSHA.";

/** "osha-300a-2026.pdf" */
export function osha300aFileName(year: number): string {
  return `osha-300a-${year}.pdf`;
}

const count = (n: number | null | undefined) => (n == null ? "" : n.toLocaleString("en-US"));

function field(page: PdfPage, x: number, y: number, label: string, value: string, w: number) {
  page.text(x, y, label, { size: 7 });
  page.text(x, y + 13, fitText(value, w, 10, "bold"), { size: 10, font: "bold" });
  page.line(x, y + 16, x + w, y + 16, 0.4);
}

/** One total: the number in a box over its column letter, the label to its right. */
function total(page: PdfPage, x: number, y: number, n: number, col: string, label: string) {
  page.rect(x, y, 52, 22, { stroke: true });
  page.text(x + 46, y + 15, count(n), { size: 12, font: "bold", align: "right" });
  page.text(x + 26, y + 31, `(${col})`, { size: 7, align: "center" });
  wrapText(label, 120, 8).forEach((l, i) => {
    page.text(x + 58, y + 9 + i * 9.5, l, { size: 8 });
  });
}

export function osha300aPdf(log: OshaLogDto): Uint8Array {
  const { year, summary: s, settings: e, dates } = log;
  const pdf = new PdfDocument({ title: `OSHA 300A summary ${year}: ${log.companyName}` });
  const page = pdf.addPage(W, H);

  page.text(M, 40, "Summary of Work-Related Injuries and Illnesses", { size: 16, font: "bold" });
  page.text(M, 55, "OSHA Form 300A equivalent (29 CFR part 1904)", { size: 9 });
  page.text(W - M, 34, "Year", { size: 8, align: "right" });
  page.text(W - M, 54, String(year), { size: 20, font: "bold", align: "right" });

  const intro =
    `Post this summary from February 1 until April 30, ${year + 1} (Sec. 1904.32(b)(6)), in a ` +
    "conspicuous place where notices to employees are customarily posted, not altered, defaced or " +
    "covered by other material (Sec. 1904.32(b)(5)). Totals come from every case on the year's " +
    "OSHA 300 Log; with no recordable cases, every total is zero (Sec. 1904.32(b)(2)).";
  let y = 72;
  for (const l of wrapText(intro, W - 2 * M, 8)) {
    page.text(M, y, l, { size: 8 });
    y += 10;
  }

  // While anything § 1904.32(b)(2)-(3) asks for is missing, the page says it is not ready to post.
  if (log.missing.length) {
    y += 2;
    const draft = `DRAFT - not ready to post. Still missing: ${log.missing.join("; ")}.`;
    const lines = wrapText(draft, W - 2 * M - 16, 8.5, "bold");
    page.rect(M, y - 2, W - 2 * M, lines.length * 11 + 8, { fill: 0.88, stroke: true });
    lines.forEach((l, i) => {
      page.text(M + 8, y + 10 + i * 11, l, { size: 8.5, font: "bold" });
    });
    y += lines.length * 11 + 10;
  }

  // Left: the log's column totals.
  const top = Math.max(y + 14, 118);
  const lx = M;
  page.text(lx, top, "Number of cases", { size: 11, font: "bold" });
  const caseTotals: [number, string, string][] = [
    [s.deaths, "G", "Total number of deaths"],
    [s.daysAwayCases, "H", "Total number of cases with days away from work"],
    [s.transferCases, "I", "Total number of cases with job transfer or restriction"],
    [s.otherCases, "J", "Total number of other recordable cases"],
  ];
  caseTotals.forEach(([n, col, label], i) => {
    total(page, lx + (i % 2) * 196, top + 10 + Math.floor(i / 2) * 44, n, col, label);
  });

  const daysTop = top + 108;
  page.text(lx, daysTop, "Number of days", { size: 11, font: "bold" });
  total(page, lx, daysTop + 10, s.daysAway, "K", "Total number of days away from work");
  total(
    page,
    lx + 196,
    daysTop + 10,
    s.daysRestricted,
    "L",
    "Total number of days of job transfer or restriction",
  );

  const typesTop = daysTop + 64;
  page.text(lx, typesTop, "Injury and illness types", { size: 11, font: "bold" });
  page.text(lx + 156, typesTop, "Total number of ...", { size: 8 });
  OSHA_CASE_TYPES.forEach((t, i) => {
    total(
      page,
      lx + (i % 2) * 196,
      typesTop + 10 + Math.floor(i / 2) * 40,
      s.byType[t],
      `M${i + 1}`,
      OSHA_CASE_TYPE_LABELS[t],
    );
  });

  // Right: establishment, employment, certification.
  const rx = 452;
  const rw = W - M - rx;
  page.line(rx - 16, top - 10, rx - 16, H - 64, 0.4);
  let ry = top;
  page.text(rx, ry, "Establishment information", { size: 11, font: "bold" });
  ry += 12;
  field(page, rx, ry, "Company", log.companyName, rw);
  ry += 26;
  field(page, rx, ry, "Establishment name", e.establishmentName ?? "", rw);
  ry += 26;
  field(page, rx, ry, "Establishment address", e.establishmentAddress ?? "", rw);
  ry += 26;
  field(page, rx, ry, "Industry description", industryDescription(e.naics), rw * 0.66 - 8);
  field(page, rx + rw * 0.66, ry, "NAICS code", e.naics ?? "", rw * 0.34);
  ry += 36;
  page.text(rx, ry, "Employment information", { size: 11, font: "bold" });
  ry += 12;
  field(
    page,
    rx,
    ry,
    "Annual average number of employees",
    count(e.averageEmployees),
    rw * 0.5 - 8,
  );
  field(
    page,
    rx + rw * 0.5,
    ry,
    "Total hours worked by all employees",
    count(e.hoursWorked),
    rw * 0.5,
  );
  ry += 36;
  page.text(rx, ry, "Sign here", { size: 11, font: "bold" });
  ry += 12;
  for (const l of wrapText(OSHA_300A_CERTIFICATION, rw, 8)) {
    page.text(rx, ry, l, { size: 8 });
    ry += 10;
  }
  ry += 4;
  field(page, rx, ry, "Company executive", e.certifiedBy ?? "", rw * 0.55 - 8);
  field(page, rx + rw * 0.55, ry, "Title", e.certifiedTitle ?? "", rw * 0.45);
  ry += 30;
  // Form 300A's certification row: signature, then the executive's phone and the date. The phone is
  // the company's, saved under People and company → Company details; blank when none is saved.
  field(page, rx, ry, "Signature", "", rw * 0.4 - 8);
  field(page, rx + rw * 0.4, ry, "Phone", log.companyPhone ?? "", rw * 0.33 - 8);
  field(page, rx + rw * 0.73, ry, "Date", e.certifiedOn ?? "", rw * 0.27);
  ry += 26;
  for (const l of wrapText(
    "The executive is an owner (sole proprietorship or partnership), a corporate officer, the " +
      "highest ranking official at the establishment, or that official's immediate supervisor " +
      "(Sec. 1904.32(b)(4)).",
    rw,
    7,
  )) {
    page.text(rx, ry, l, { size: 7 });
    ry += 8.5;
  }

  // Footer: what this is, and how long to keep it.
  const fy = H - 40;
  page.line(M, fy - 12, W - M, fy - 12, 0.3);
  const notice = `${OSHA_300A_NOTICE} Keep it with the log through ${dates.keepUntil} (Sec. 1904.33(a)).`;
  wrapText(notice, W - 2 * M, 7).forEach((l, j) => {
    page.text(M, fy + j * 9, l, { size: 7 });
  });
  return pdf.toBytes();
}
