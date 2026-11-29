// First article balloons (services/rfq/balloons.ts): the drawing PDF with numbered balloons, numbered
// as the Form 3 CSV numbers its rows; refused for a file with nothing found (a scan until its rows are
// clicked); invisible across shops. A scanned drawing opens the first article screen with no drafted
// rows, and the inspector's rows are ballooned where they click.

import type { RfqDetailDto } from "@shared/api";
import { zoneGrid } from "@shared/drawing-zones";
import type { FaiSheetDto } from "@shared/fai-results";
import { type PdfLayout, readPdfLayout } from "@shared/pdf-text";
import { describe, expect, it } from "vitest";
import { scannedDrawing } from "../../src/worker/services/rfq/balloons";
import { drawingPdf, scanPdf } from "../fixtures/drawing-pdf";
import { api, json, setupTenant } from "./helpers";

async function rfqWith(
  t: Awaited<ReturnType<typeof setupTenant>>,
  name: string,
  body: BlobPart,
  type: string,
) {
  const form = new FormData();
  form.set("subject", "RFQ - bracket");
  form.set("bodyText", "Please quote BRK-1001, qty 10.");
  form.append("files", new File([body], name, { type }));
  return json<RfqDetailDto>(
    api(t.path("/rfqs"), { method: "POST", as: t.userId, body: form }),
    201,
  );
}

const DRAWING = new Uint8Array(
  drawingPdf({
    titleBlock: ["DWG NO: BRK-1001 REV B", "MATERIAL: 6061-T6 ALUMINUM"],
    notes: ["1. BREAK SHARP EDGES .010 MAX", "2. 3.250 +/-.005 OVERALL"],
  }),
);

describe("ballooned drawing", () => {
  it("returns the PDF with the original bytes first and one balloon per listed characteristic", async () => {
    const t = await setupTenant();
    const rfq = await rfqWith(t, "BRK-1001.pdf", DRAWING, "application/pdf");
    const f = rfq.files[0];
    expect(f?.hasText).toBe(true);
    const res = await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/ballooned.pdf`), {
      as: t.userId,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toContain("BRK-1001-ballooned.pdf");
    const out = new Uint8Array(await res.arrayBuffer());
    expect(out.length).toBeGreaterThan(DRAWING.length);
    expect(Buffer.from(out.subarray(0, DRAWING.length)).equals(Buffer.from(DRAWING))).toBe(true);
    // The CSV lists notes 1 and 2 and the material: three rows, three balloons, none missed.
    const csv = await (
      await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/form3.csv`), { as: t.userId })
    ).text();
    const rows = csv.trimEnd().split("\r\n");
    const head = rows.findIndex((r) => r.startsWith("Char. No.,"));
    expect(rows.length - head - 1).toBe(Number(res.headers.get("x-balloons-placed")));
    expect(res.headers.get("x-balloons-unplaced")).toBe("");
  });

  it("refuses a scan with no clicked rows, and another shop's file", async () => {
    const t = await setupTenant();
    const scan = await rfqWith(t, "scan.pdf", new Uint8Array(scanPdf()), "application/pdf");
    const none = await api(t.path(`/rfqs/${scan.id}/files/${scan.files[0]?.id}/ballooned.pdf`), {
      as: t.userId,
    });
    expect(none.status).toBe(400);
    expect(JSON.stringify(await none.json())).toContain("click");

    const rfq = await rfqWith(t, "BRK-1001.pdf", DRAWING, "application/pdf");
    const other = await setupTenant();
    const cross = await api(other.path(`/rfqs/${rfq.id}/files/${rfq.files[0]?.id}/ballooned.pdf`), {
      as: other.userId,
    });
    expect(cross.status).toBe(404);
  });
});

// Drawing zones (services/rfq/balloons.ts drawingZones): read from a zoned border's labels, shown on
// the inspection screen as a suggestion and written into the CSV's Reference Location.
describe("drawing zones", () => {
  const ZONED = new Uint8Array(
    drawingPdf({
      titleBlock: ["DWG NO: BRK-1001 REV B", "MATERIAL: 6061-T6 ALUMINUM"],
      notes: ["1. BREAK SHARP EDGES .010 MAX", "2. 3.250 +/-.005 OVERALL"],
      zones: true,
    }),
  );

  it("fills Reference Location from the border, and the inspector's own zone wins", async () => {
    const t = await setupTenant();
    const rfq = await rfqWith(t, "BRK-1001.pdf", ZONED, "application/pdf");
    const f = rfq.files[0];
    const sheetPath = t.path(`/rfqs/${rfq.id}/files/${f?.id}/first-article`);
    const sheet = await json<FaiSheetDto>(api(sheetPath, { as: t.userId }));
    const zoneOf = (start: string) =>
      sheet.zones[sheet.rows.find((r) => r.requirement.includes(start))?.no ?? ""];
    // The notes are top left (row D, column 6); the title block's material is bottom right (A, 2).
    expect(zoneOf("BREAK SHARP")).toBe("D6");
    expect(zoneOf("3.250")).toBe("D6");
    expect(zoneOf("6061-T6")).toBe("A2");

    const csvRows = async () =>
      (
        await (
          await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/form3.csv`), { as: t.userId })
        ).text()
      )
        .trimEnd()
        .split("\r\n");
    let rows = await csvRows();
    let head = rows.findIndex((r) => r.startsWith("Char. No.,"));
    expect(rows.slice(head + 1).map((r) => r.split(",")[1])).toEqual(
      sheet.rows.map((r) => sheet.zones[r.no]),
    );
    expect(rows.find((r) => r.startsWith("Draft,"))).toContain("zone read from the border");

    // A zone the inspector typed is kept over the border's.
    const first = sheet.rows[0]?.no ?? "";
    await json<FaiSheetDto>(
      api(sheetPath, {
        method: "PUT",
        as: t.userId,
        json: { entries: { [first]: { location: "SECTION A-A" } }, added: [] },
      }),
    );
    rows = await csvRows();
    head = rows.findIndex((r) => r.startsWith("Char. No.,"));
    expect(rows[head + 1]?.split(",")[1]).toBe("SECTION A-A");
    expect(rows[head + 2]?.split(",")[1]).toBe(sheet.zones[sheet.rows[1]?.no ?? ""]);
  });

  it("gives no zones for a drawing without a zoned border", async () => {
    const t = await setupTenant();
    const rfq = await rfqWith(t, "BRK-1001.pdf", DRAWING, "application/pdf");
    const sheet = await json<FaiSheetDto>(
      api(t.path(`/rfqs/${rfq.id}/files/${rfq.files[0]?.id}/first-article`), { as: t.userId }),
    );
    expect(sheet.zones).toEqual({});
    // The screen is offered the browser's read of its border.
    expect(sheet.bordersUnread).toEqual([0]);
    expect(sheet.bordersRead).toEqual([]);
  });

  // A border whose labels are drawn as lines: the text gives no grid, the browser reads the border
  // by OCR (client/lib/ocr.ts readBorders) and the grid is saved with the sheet. Stood in for here by
  // the grid the text layer of the same drawing with its labels as text gives.
  it("takes the zones from a border grid saved from the browser, and keeps it", async () => {
    const zonedLayout = (await readPdfLayout(ZONED)) as PdfLayout;
    const grid = zoneGrid(zonedLayout, 0);
    expect(grid).not.toBeNull();
    const t = await setupTenant();
    const zoned = await rfqWith(t, "BRK-1001-zoned.pdf", ZONED, "application/pdf");
    const textZones = await json<FaiSheetDto>(
      api(t.path(`/rfqs/${zoned.id}/files/${zoned.files[0]?.id}/first-article`), {
        as: t.userId,
      }),
    );
    expect(textZones.bordersUnread).toEqual([]);

    const rfq = await rfqWith(t, "BRK-1001.pdf", DRAWING, "application/pdf");
    const f = rfq.files[0];
    const sheetPath = t.path(`/rfqs/${rfq.id}/files/${f?.id}/first-article`);
    const saved = await json<FaiSheetDto>(
      api(sheetPath, {
        method: "PUT",
        as: t.userId,
        json: { entries: {}, added: [], grids: { "0": grid } },
      }),
    );
    expect(saved.bordersUnread).toEqual([]);
    expect(saved.bordersRead).toEqual([0]);
    // The same zones as the drawing whose labels are text.
    expect(saved.zones).toEqual(textZones.zones);
    expect(Object.keys(saved.zones).length).toBeGreaterThan(0);

    // A later save without grids keeps the one saved.
    const first = saved.rows[0]?.no ?? "";
    const again = await json<FaiSheetDto>(
      api(sheetPath, {
        method: "PUT",
        as: t.userId,
        json: { entries: { [first]: { result: "accept" } }, added: [] },
      }),
    );
    expect(again.zones).toEqual(textZones.zones);
    const csv = (
      await (await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/form3.csv`), { as: t.userId })).text()
    )
      .trimEnd()
      .split("\r\n");
    const head = csv.findIndex((r) => r.startsWith("Char. No.,"));
    expect(csv.slice(head + 1).map((r) => r.split(",")[1])).toEqual(
      again.rows.map((r) => textZones.zones[r.no]),
    );

    // A grid that is not a border's is refused.
    const bad = await api(sheetPath, {
      method: "PUT",
      as: t.userId,
      json: {
        entries: {},
        added: [],
        grids: { "0": { rows: { labels: ["A"], centres: [1] }, cols: grid?.cols } },
      },
    });
    expect(bad.status).toBe(400);
  });
});

// The inspector's rows (first article screen) reach the ballooned drawing and the zones: an added row
// found in the drawing's text gets a balloon and a zone, one not found is named as unplaced, and a
// drafted row marked "not a characteristic" loses its balloon.
describe("ballooned drawing with the inspector's rows", () => {
  const WITH_BASIC = new Uint8Array(
    drawingPdf({
      titleBlock: ["DWG NO: BRK-1001 REV B", "MATERIAL: 6061-T6 ALUMINUM", "[2.000] BASIC"],
      notes: ["1. BREAK SHARP EDGES .010 MAX", "2. 3.250 +/-.005 OVERALL"],
      zones: true,
    }),
  );

  it("balloons and zones a found added row, names the missing one, and drops a not-a-characteristic row", async () => {
    const t = await setupTenant();
    const rfq = await rfqWith(t, "BRK-1001.pdf", WITH_BASIC, "application/pdf");
    const f = rfq.files[0];
    const sheetPath = t.path(`/rfqs/${rfq.id}/files/${f?.id}/first-article`);
    const before = await json<FaiSheetDto>(api(sheetPath, { as: t.userId }));
    expect(before.pdf).toBe(true);
    expect(before.addedFound).toEqual([]);
    // The basic dimension is not drafted (a basic dimension has no tolerance to list).
    expect(before.rows.some((r) => r.requirement.includes("BASIC"))).toBe(false);
    const drafted = before.rows.length;
    const first = before.rows[0]?.no ?? "";

    const saved = await json<FaiSheetDto>(
      api(sheetPath, {
        method: "PUT",
        as: t.userId,
        json: {
          entries: { [first]: { notApplicable: true } },
          added: [
            {
              requirement: "[2.000] BASIC",
              lower: null,
              upper: null,
              unit: null,
              record: "accept/reject",
            },
            {
              requirement: "CHAMFER .02 X 45",
              lower: null,
              upper: null,
              unit: null,
              record: "accept/reject",
            },
          ],
        },
      }),
    );
    const [found, missing] = saved.rows.filter((r) => r.kind === "added").map((r) => r.no);
    expect(saved.addedFound).toEqual([found]);
    // The title block is bottom right, zone A2, as the material line's.
    expect(saved.zones[found ?? ""]).toBe("A2");
    expect(saved.zones[missing ?? ""]).toBeUndefined();

    const res = await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/ballooned.pdf`), { as: t.userId });
    expect(res.status).toBe(200);
    // Every drafted row but the first (marked not a characteristic), plus the found added row.
    expect(Number(res.headers.get("x-balloons-placed"))).toBe(drafted - 1 + 1);
    expect(res.headers.get("x-balloons-unplaced")).toBe(missing);
    // The CSV's Reference Location for the added row is the zone too.
    const csv = await (
      await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/form3.csv`), { as: t.userId })
    ).text();
    expect(
      csv
        .split("\r\n")
        .find((r) => r.startsWith(`${found},`))
        ?.split(",")[1],
    ).toBe("A2");
  });

  it("titles the ballooned PDF with the drawing's name and the sheet's serial numbers", async () => {
    const t = await setupTenant();
    const rfq = await rfqWith(t, "BRK-1001.pdf", DRAWING, "application/pdf");
    const f = rfq.files[0];
    const sheetPath = t.path(`/rfqs/${rfq.id}/files/${f?.id}/first-article`);
    const titleOf = async () => {
      const res = await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/ballooned.pdf`), {
        as: t.userId,
      });
      expect(res.status).toBe(200);
      const text = Buffer.from(await res.arrayBuffer()).toString("latin1");
      const hex = [...text.matchAll(/\/Title <FEFF([0-9A-F]*)>/g)].at(-1)?.[1] ?? "";
      return String.fromCharCode(...(hex.match(/.{4}/g) ?? []).map((h) => Number.parseInt(h, 16)));
    };
    expect(await titleOf()).toBe("BRK-1001 - first article balloons");
    const put = await api(sheetPath, {
      method: "PUT",
      as: t.userId,
      json: { parts: ["001", " 002 ", ""], entries: {}, added: [] },
    });
    expect(put.status).toBe(200);
    expect(await titleOf()).toBe("BRK-1001 - first article balloons, S/N 001, 002");
  });

  it("balloons a missing row in the zone the inspector typed for it, and says so", async () => {
    const t = await setupTenant();
    const rfq = await rfqWith(t, "BRK-1001.pdf", WITH_BASIC, "application/pdf");
    const f = rfq.files[0];
    const sheetPath = t.path(`/rfqs/${rfq.id}/files/${f?.id}/first-article`);
    const before = await json<FaiSheetDto>(api(sheetPath, { as: t.userId }));
    const drafted = before.rows.length;
    const missing = String(drafted + 1);
    const chamfer = {
      requirement: "CHAMFER .02 X 45",
      lower: null,
      upper: null,
      unit: null,
      record: "accept/reject",
    };
    const saved = await json<FaiSheetDto>(
      api(sheetPath, {
        method: "PUT",
        as: t.userId,
        json: { entries: { [missing]: { location: "b-3" } }, added: [chamfer] },
      }),
    );
    expect(saved.rows.find((r) => r.kind === "added")?.no).toBe(missing);
    expect(saved.addedFound).toEqual([]);
    expect(saved.byZone).toEqual([missing]);
    const res = await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/ballooned.pdf`), { as: t.userId });
    expect(res.status).toBe(200);
    expect(Number(res.headers.get("x-balloons-placed"))).toBe(drafted + 1);
    expect(res.headers.get("x-balloons-unplaced")).toBe("");
    expect(res.headers.get("x-balloons-by-zone")).toBe(missing);
    // The CSV keeps the typed location as written.
    const csv = await (
      await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/form3.csv`), { as: t.userId })
    ).text();
    expect(
      csv
        .split("\r\n")
        .find((r) => r.startsWith(`${missing},`))
        ?.split(",")[1],
    ).toBe("b-3");

    // A location that is not a zone on the border leaves it for the inspector, as before.
    const other = await json<FaiSheetDto>(
      api(sheetPath, {
        method: "PUT",
        as: t.userId,
        json: { entries: { [missing]: { location: "view A" } }, added: [chamfer] },
      }),
    );
    expect(other.byZone).toEqual([]);
    const res2 = await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/ballooned.pdf`), {
      as: t.userId,
    });
    expect(res2.headers.get("x-balloons-unplaced")).toBe(missing);
    expect(res2.headers.get("x-balloons-by-zone")).toBe("");
  });
  it("balloons a row where the inspector clicked, saves the spot and offers its zone", async () => {
    const t = await setupTenant();
    const rfq = await rfqWith(t, "BRK-1001.pdf", WITH_BASIC, "application/pdf");
    const f = rfq.files[0];
    const sheetPath = t.path(`/rfqs/${rfq.id}/files/${f?.id}/first-article`);
    const before = await json<FaiSheetDto>(api(sheetPath, { as: t.userId }));
    const drafted = before.rows.length;
    const missing = String(drafted + 1);
    const chamfer = {
      requirement: "CHAMFER .02 X 45",
      lower: null,
      upper: null,
      unit: null,
      record: "accept/reject",
    };
    const saved = await json<FaiSheetDto>(
      api(sheetPath, {
        method: "PUT",
        as: t.userId,
        // A typed zone too: the click wins over it.
        json: {
          entries: { [missing]: { location: "b-3", at: { page: 0, x: 123.456, y: 234.5 } } },
          added: [chamfer],
        },
      }),
    );
    const row = saved.rows.find((r) => r.no === missing);
    expect(row?.entry.at).toEqual({ page: 0, x: 123.46, y: 234.5 });
    expect(saved.byClick).toEqual([missing]);
    expect(saved.byZone).toEqual([]);
    expect(saved.addedFound).toEqual([]);
    const res = await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/ballooned.pdf`), { as: t.userId });
    expect(res.status).toBe(200);
    expect(Number(res.headers.get("x-balloons-placed"))).toBe(drafted + 1);
    expect(res.headers.get("x-balloons-by-click")).toBe(missing);
    expect(res.headers.get("x-balloons-unplaced")).toBe("");

    // A spot on a sheet the file does not have is saved, but the balloons ignore it.
    const off = await json<FaiSheetDto>(
      api(sheetPath, {
        method: "PUT",
        as: t.userId,
        json: { entries: { [missing]: { at: { page: 9, x: 10, y: 10 } } }, added: [chamfer] },
      }),
    );
    expect(off.byClick).toEqual([]);
    // A spot that is not a page and a point is refused.
    const bad = await api(sheetPath, {
      method: "PUT",
      as: t.userId,
      json: { entries: { [missing]: { at: { page: 0, x: "1", y: 2 } } }, added: [chamfer] },
    });
    expect(bad.status).toBe(400);
  });
});

describe("a scanned drawing", () => {
  it("opens with no rows, takes the inspector's rows and balloons them where clicked", async () => {
    const t = await setupTenant();
    const rfq = await rfqWith(t, "BRK-1001.pdf", new Uint8Array(scanPdf()), "application/pdf");
    const f = rfq.files[0];
    expect(f?.hasText).toBe(false);
    expect(f?.conversionError).toBeNull();
    const sheetPath = t.path(`/rfqs/${rfq.id}/files/${f?.id}/first-article`);
    const before = await json<FaiSheetDto>(api(sheetPath, { as: t.userId }));
    expect(before.scanned).toBe(true);
    expect(before.pdf).toBe(true);
    expect(before.rows).toEqual([]);
    expect(before.partNumber).toBe(null);

    const length = {
      requirement: "3.250 ±.005",
      lower: 3.245,
      upper: 3.255,
      unit: "in",
      record: "value",
    };
    const chamfer = {
      requirement: "CHAMFER .02 X 45",
      lower: null,
      upper: null,
      unit: null,
      record: "accept/reject",
    };
    const saved = await json<FaiSheetDto>(
      api(sheetPath, {
        method: "PUT",
        as: t.userId,
        json: {
          entries: {
            "1": { at: { page: 0, x: 200, y: 300 }, result: "3.251" },
            "2": { at: { page: 0, x: 400, y: 150 }, result: "accept" },
          },
          added: [length, chamfer],
        },
      }),
    );
    expect(saved.rows.map((r) => r.no)).toEqual(["1", "2"]);
    expect(saved.rows.map((r) => r.verdict)).toEqual(["accept", "accept"]);
    expect(saved.byClick).toEqual(["1", "2"]);

    const res = await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/ballooned.pdf`), { as: t.userId });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-balloons-placed")).toBe("2");
    expect(res.headers.get("x-balloons-by-click")).toBe("1,2");
    const pdf = new Uint8Array(await res.arrayBuffer());
    const original = new Uint8Array(scanPdf());
    expect(pdf.slice(0, original.length)).toEqual(original);

    const csv = await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/form3.csv`), { as: t.userId });
    expect(csv.status).toBe(200);
    const rows = (await csv.text()).trimEnd().split("\r\n");
    const head = rows.findIndex((r) => r.includes("Char. No.,"));
    expect(rows.slice(head + 1).map((r) => r.split(",")[0])).toEqual(["1", "2"]);

    const forms = await api(t.path(`/rfqs/${rfq.id}/files/${f?.id}/first-article/forms`), {
      as: t.userId,
    });
    expect(forms.status).toBe(200);
  });

  it("is a PDF that read without error and gave no text, nothing else", () => {
    const pdf = "application/pdf";
    expect(scannedDrawing({ mimeType: pdf, extractedText: " \n", conversionError: null })).toBe(
      true,
    );
    expect(scannedDrawing({ mimeType: pdf, extractedText: "DWG", conversionError: null })).toBe(
      false,
    );
    expect(scannedDrawing({ mimeType: pdf, extractedText: null, conversionError: "bad" })).toBe(
      false,
    );
    const step = {
      mimeType: "application/octet-stream",
      extractedText: null,
      conversionError: null,
    };
    expect(scannedDrawing(step)).toBe(false);
  });
});
