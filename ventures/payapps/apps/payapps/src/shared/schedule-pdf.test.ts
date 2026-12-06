// The schedule PDF reader on made-up sheets laid out as P6 and Microsoft Project print them, and on
// a real PDF Chromium printed (test/fixtures/README.md, "Schedule PDF fixtures").
import { readFileSync } from "node:fs";
import type { PdfText, TextRun } from "@shared/pdf/text";
import { describe, expect, it } from "vitest";
import {
  headerColumn,
  pdfDay,
  pdfDuration,
  pdfLinks,
  readPdfSchedule,
  scheduleFromText,
} from "./schedule-pdf";

/** A run of 8 pt text at x, on the baseline y, about 4.4 pt a character wide. */
const run = (x: number, y: number, text: string, size = 8): TextRun => ({
  x0: x,
  x1: x + text.length * size * 0.55,
  y,
  size,
  text,
});
const sheet = (...pages: TextRun[][]): PdfText =>
  ({ pages: pages.map((runs, i) => ({ page: i + 1, runs, rules: [] })) }) as unknown as PdfText;

/** One row of a P6 "Classic schedule layout" print: ID, name, orig dur, start, finish, then a bar label. */
const p6Row = (y: number, id: string, name: string, dur: string, start: string, finish: string) =>
  [
    id ? run(20, y, id) : null,
    run(80, y, name),
    dur ? run(300, y, dur) : null,
    start ? run(340, y, start) : null,
    finish ? run(410, y, finish) : null,
    // The Gantt's bar label, far right of the table.
    run(560, y, name),
  ].filter((r): r is TextRun => r !== null);

describe("pdfDay", () => {
  it("reads P6, Project, long and ISO dates with their marks", () => {
    expect(pdfDay("12-Mar-26")).toEqual({ iso: "2026-03-12", actual: false });
    expect(pdfDay("02-Mar-26 A")).toEqual({ iso: "2026-03-02", actual: true });
    expect(pdfDay("05-Apr-2026*")).toEqual({ iso: "2026-04-05", actual: false });
    expect(pdfDay("Thu 3/12/26")).toEqual({ iso: "2026-03-12", actual: false });
    expect(pdfDay("March 12, 2026")).toEqual({ iso: "2026-03-12", actual: false });
    expect(pdfDay("2026-03-12")).toEqual({ iso: "2026-03-12", actual: false });
  });
  it("turns down what is not a real date", () => {
    expect(pdfDay("30-Feb-26")).toBeNull();
    expect(pdfDay("13/40/26")).toBeNull();
    expect(pdfDay("A1010")).toBeNull();
    expect(pdfDay("5d")).toBeNull();
    expect(pdfDay("Mobilize")).toBeNull();
  });
});

describe("pdfDuration, headerColumn and pdfLinks", () => {
  it("reads durations in days and weeks", () => {
    expect(pdfDuration("5")).toBe(5);
    expect(pdfDuration("5d")).toBe(5);
    expect(pdfDuration("3 days")).toBe(3);
    expect(pdfDuration("2w")).toBe(10);
    expect(pdfDuration("0 days")).toBe(0);
    expect(pdfDuration("Rough in")).toBeNull();
  });
  it("names the columns P6 and Project print", () => {
    expect(headerColumn("Activity ID")).toBe("id");
    expect(headerColumn("Task Name")).toBe("name");
    expect(headerColumn("Original Duration")).toBe("duration");
    expect(headerColumn("Start")).toBe("start");
    expect(headerColumn("Finish")).toBe("finish");
    expect(headerColumn("% Complete")).toBe("percent");
    expect(headerColumn("Activity % Complete")).toBe("percent");
    expect(headerColumn("Predecessors")).toBe("predecessors");
    expect(headerColumn("Total Float")).toBeNull();
  });
  it("reads Project's and P6's predecessor lists", () => {
    expect(pdfLinks("3FS+2 days, 4, 5SS")).toEqual([
      { code: "3", type: "FS", lagDays: 2 },
      { code: "4", type: "FS", lagDays: 0 },
      { code: "5", type: "SS", lagDays: 0 },
    ]);
    expect(pdfLinks("A1000, A1010FF-1w")).toEqual([
      { code: "A1000", type: "FS", lagDays: 0 },
      { code: "A1010", type: "FF", lagDays: -5 },
    ]);
  });
});

describe("scheduleFromText", () => {
  it("reads a P6 print: bands as WBS, actual marks, a wrapped name, a milestone, two pages", () => {
    const header = [
      run(20, 60, "Activity ID"),
      run(80, 60, "Activity Name"),
      run(300, 55, "Original"),
      run(300, 64, "Duration"),
      run(340, 60, "Start"),
      run(410, 60, "Finish"),
      run(470, 60, "Total Float"),
      run(560, 60, "Mar 2026"),
    ];
    const page1 = [
      run(20, 20, "Riverside Clinic TI"),
      run(400, 20, "Data Date 01-Mar-26"),
      ...header,
      ...p6Row(80, "", "Level 1", "40", "02-Mar-26 A", "24-Apr-26"),
      ...p6Row(92, "A1000", "Notice to proceed", "0", "", "02-Mar-26 A"),
      ...p6Row(104, "A1010", "Layout and underground", "5", "02-Mar-26 A", "06-Mar-26 A"),
      ...p6Row(116, "E-1000", "Electrical rough-in, walls", "10", "09-Mar-26 A", "20-Mar-26"),
      run(80, 125, "and ceilings Level 1"),
      run(20, 300, "Page 1 of 2"),
    ];
    const page2 = [
      ...header,
      ...p6Row(80, "", "Level 2", "30", "23-Mar-26", "01-May-26"),
      ...p6Row(92, "E-2000", "Electrical rough-in Level 2", "2w", "23-Mar-26", "03-Apr-26*"),
      run(20, 300, "Page 2 of 2"),
    ];
    const r = scheduleFromText(sheet(page1, page2), "Riverside.pdf");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.project.dataDate).toBe("2026-03-01");
    expect(r.pages).toEqual([1, 2]);
    expect(r.columns).toEqual(["id", "name", "duration", "start", "finish"]);
    expect(r.skippedSummary).toBe(2);
    const by = new Map(r.activities.map((a) => [a.code, a]));
    expect([...by.keys()]).toEqual(["A1000", "A1010", "E-1000", "E-2000"]);
    expect(by.get("A1000")).toMatchObject({
      milestone: true,
      startOn: "2026-03-02",
      finishOn: "2026-03-02",
      percentComplete: 100,
      wbs: "Level 1",
    });
    expect(by.get("A1010")).toMatchObject({ percentComplete: 100, percentPrinted: false });
    expect(by.get("E-1000")).toMatchObject({
      name: "Electrical rough-in, walls and ceilings Level 1",
      startOn: "2026-03-09",
      finishOn: "2026-03-20",
      percentComplete: 1,
      milestone: false,
    });
    expect(by.get("E-2000")).toMatchObject({
      wbs: "Level 2",
      startOn: "2026-03-23",
      finishOn: "2026-04-03",
      percentComplete: 0,
    });
  });

  it("reads a Project print: ID, weekday dates, % complete and predecessors", () => {
    const runs = [
      run(20, 60, "ID"),
      run(40, 60, "Task Name"),
      run(220, 60, "Duration"),
      run(270, 60, "Start"),
      run(330, 60, "Finish"),
      run(390, 60, "% Complete"),
      run(440, 60, "Predecessors"),
    ];
    const rows: [string, string, string, string, string, string, string][] = [
      ["1", "Mobilize", "1 day", "Mon 3/2/26", "Mon 3/2/26", "100%", ""],
      ["2", "Rough plumbing", "5 days", "Tue 3/3/26", "Mon 3/9/26", "40%", "1"],
      ["3", "Inspection", "0 days", "Mon 3/9/26", "Mon 3/9/26", "0%", "2FS+2 days"],
    ];
    rows.forEach(([id, name, dur, s, f, pct, pred], i) => {
      const y = 80 + i * 12;
      const [sw, sd] = s.split(" ") as [string, string];
      const [fw, fd] = f.split(" ") as [string, string];
      runs.push(run(24, y, id), run(40, y, name), run(220, y, dur));
      // Weekday and date drawn as two runs, a space apart.
      runs.push(run(270, y, sw), run(270 + sw.length * 4.4 + 2, y, sd));
      runs.push(run(330, y, fw), run(330 + fw.length * 4.4 + 2, y, fd));
      runs.push(run(400, y, pct));
      if (pred) runs.push(run(440, y, pred));
    });
    const r = scheduleFromText(sheet(runs));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.activities.map((a) => [a.code, a.percentComplete, a.milestone])).toEqual([
      ["1", 100, false],
      ["2", 40, false],
      ["3", 0, true],
    ]);
    expect(r.activities[1]?.predecessors).toEqual([{ code: "1", type: "FS", lagDays: 0 }]);
    expect(r.activities[2]?.predecessors).toEqual([{ code: "2", type: "FS", lagDays: 2 }]);
    expect(r.activities[1]).toMatchObject({ startOn: "2026-03-03", finishOn: "2026-03-09" });
  });

  it("gives an activity printed with no ID a stable one from its name", () => {
    const runs = [
      run(20, 60, "Description"),
      run(200, 60, "Start"),
      run(260, 60, "Finish"),
      run(20, 80, "Frame walls"),
      run(200, 80, "3/2/26"),
      run(260, 80, "3/6/26"),
    ];
    const r = scheduleFromText(sheet(runs));
    expect(r.ok && r.activities[0]?.code).toBe("PDF frame walls");
  });

  it("says what is wrong with a sheet that is not a schedule, or a scan", () => {
    const notes = scheduleFromText(sheet([run(20, 60, "Meeting minutes"), run(20, 80, "3/2/26")]));
    expect(notes.ok).toBe(false);
    if (!notes.ok) expect(notes.error).toMatch(/No schedule table found/);
    const scan = scheduleFromText(sheet([]));
    expect(scan.ok).toBe(false);
    if (!scan.ok) expect(scan.error).toMatch(/no text to read/);
  });

  it("turns down bytes that are not a PDF in words", async () => {
    const r = await readPdfSchedule(new TextEncoder().encode("ERMHDR\t19.12"));
    expect(r.ok).toBe(false);
  });
});

describe("a schedule PDF printed by Chromium", () => {
  it("reads the P6-style layout's activities", async () => {
    const bytes = new Uint8Array(
      readFileSync(new URL("../../test/fixtures/schedule-p6-chrome.pdf", import.meta.url)),
    );
    const r = await readPdfSchedule(bytes, "schedule-p6-chrome.pdf");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.project.dataDate).toBe("2026-03-01");
    expect(r.activities.map((a) => a.code)).toEqual([
      "A1000",
      "A1010",
      "E-1000",
      "P-1000",
      "E-1100",
      "A1900",
    ]);
    const e = r.activities.find((a) => a.code === "E-1000");
    expect(e).toMatchObject({
      name: "Electrical rough-in, walls and ceilings, Level 1",
      wbs: "Riverside Clinic TI / Level 1 / Electrical",
      startOn: "2026-03-09",
      finishOn: "2026-03-20",
      percentComplete: 45,
    });
    expect(r.activities.find((a) => a.code === "A1900")).toMatchObject({ milestone: true });
    expect(r.activities.find((a) => a.code === "E-1100")?.predecessors).toEqual([
      { code: "E-1000", type: "FS", lagDays: 0 },
      { code: "P-1000", type: "SS", lagDays: 2 },
    ]);
  });
});

describe("the notes an activity from a PDF carries", () => {
  it("names the PDF and says when the percent was set from the A marks", async () => {
    const { xerNotes } = await import("./schedule-xer");
    const notes = xerNotes(
      {
        code: "E-1000",
        wbs: "Level 1",
        milestone: false,
        percentPrinted: false,
        predecessors: [
          { code: "A1010", type: "FS", lagDays: 0 },
          { code: "P-1000", type: "SS", lagDays: 2 },
        ],
      },
      { code: "A1010" },
      "pdf",
    );
    expect(notes).toBe(
      "From the GC's schedule PDF, activity E-1000. The PDF prints no percent complete: set from its actual-date marks (100 when finished, 1 when only started). WBS: Level 1. Other predecessors: SS P-1000 +2d.",
    );
  });
});
