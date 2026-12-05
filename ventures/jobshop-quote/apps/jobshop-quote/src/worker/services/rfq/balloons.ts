// First article balloons: the drawing PDF with a numbered balloon beside each characteristic of the
// Form 3 draft (shared/fai-balloons.ts). Drafted from the same stored text as the CSV
// (characteristicsCsv), so a balloon's number is that characteristic's row number in the CSV.

import { type SavedGrids, zoneGrid } from "@shared/drawing-zones";
import {
  type AddedBalloon,
  type BalloonOptions,
  type BalloonPoint,
  balloonPdf,
  placeBalloons,
  zonesByNo,
} from "@shared/fai-balloons";
import { type CharacteristicDraft, draftCharacteristics } from "@shared/fai-characteristics";
import { MAX_PARTS } from "@shared/fai-parts";
import {
  addedNumbers,
  type FaiAddedRow,
  type FaiEntry,
  MAX_SAVED_GRIDS,
} from "@shared/fai-results";
import { readPdfLayout } from "@shared/pdf-text";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { faiInspections, rfqFiles } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";

/**
 * A PDF the upload read without error but that gave no text: a scanned drawing. The first article
 * screen, the CSV, the balloons and Forms 1 and 2 accept it, with no drafted rows: every row is the
 * inspector's, ballooned where they click. A CAD file or a file that failed to read is still refused.
 */
export function scannedDrawing(f: {
  mimeType: string;
  extractedText: string | null;
  conversionError: string | null;
}): boolean {
  return f.mimeType === "application/pdf" && !f.extractedText?.trim() && !f.conversionError;
}

/**
 * What the first article screen saved, as balloon options: the inspector's added rows with their
 * numbers (after the draft's, as on the screen and in the CSV) and the drafted rows marked "not a
 * characteristic".
 */
export function balloonOptions(
  draft: CharacteristicDraft,
  saved:
    | { added: FaiAddedRow[]; entries: Record<string, FaiEntry>; grids?: SavedGrids | null }
    | null
    | undefined,
): BalloonOptions {
  if (!saved) return {};
  const nos = addedNumbers(draft.characteristics, saved.added.length);
  const added: AddedBalloon[] = saved.added.map((a, i) => ({
    no: nos[i] as string,
    requirement: a.requirement,
  }));
  const skip = new Set(
    Object.entries(saved.entries)
      .filter(([, e]) => e.notApplicable)
      .map(([no]) => no),
  );
  // The typed Reference Locations: a row whose text is not found is ballooned in its typed zone.
  const locations: Record<string, string> = {};
  for (const [no, e] of Object.entries(saved.entries))
    if (e.location?.trim()) locations[no] = e.location.trim();
  // The spots clicked on the drawing: the balloon goes just clear of each, with a leader to it.
  const points: Record<string, BalloonPoint> = {};
  for (const [no, e] of Object.entries(saved.entries)) if (e.at) points[no] = e.at;
  return { added, skip, locations, points, grids: saved.grids ?? {} };
}

/**
 * The ballooned PDF's document title: the drawing's name, "first article balloons", and the serial
 * numbers of the parts on the sheet when any are typed (as the screen and the CSV label them), so
 * the copy filed with each part's first article report says which parts it is for.
 */
export function balloonedTitle(base: string, parts: readonly string[] | null | undefined): string {
  const serials = (parts ?? [])
    .slice(0, MAX_PARTS)
    .map((p) => p.trim())
    .filter(Boolean);
  const head = `${base} - first article balloons`;
  return serials.length ? `${head}, S/N ${serials.join(", ")}` : head;
}

export interface BalloonedDrawing {
  pdf: Uint8Array;
  fileName: string;
  placed: number;
  /** Balloon numbers whose text was not found in the PDF's text layer (no balloon drawn). */
  unplaced: string[];
  /** Balloon numbers drawn in the zone the inspector typed (text not found): check them by eye. */
  byZone: string[];
  /** Balloon numbers drawn where the inspector clicked on the drawing. */
  byClick: string[];
}

export async function balloonedDrawing(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  fileId: string,
): Promise<BalloonedDrawing> {
  const f = await ctx.db
    .select({
      fileName: rfqFiles.fileName,
      mimeType: rfqFiles.mimeType,
      r2Key: rfqFiles.r2Key,
      extractedText: rfqFiles.extractedText,
      conversionError: rfqFiles.conversionError,
    })
    .from(rfqFiles)
    .where(and(eq(rfqFiles.id, fileId), eq(rfqFiles.rfqId, rfqId), eq(rfqFiles.orgId, orgId)))
    .get();
  if (!f) throw notFound("File");
  if (f.mimeType !== "application/pdf")
    throw badRequest("Balloons are drawn on PDF drawings only.");
  const scanned = scannedDrawing(f);
  if (!f.extractedText?.trim() && !scanned) {
    throw badRequest("No text was read from this file, so there is nothing to balloon.");
  }
  if (!f.r2Key.startsWith(`orgs/${orgId}/`)) throw conflict("File key outside the tenant prefix");
  const obj = await ctx.env.FILES.get(f.r2Key);
  if (!obj) throw notFound("File");
  const bytes = new Uint8Array(await obj.arrayBuffer());
  const saved = await ctx.db
    .select({
      added: faiInspections.added,
      entries: faiInspections.entries,
      parts: faiInspections.parts,
    })
    .from(faiInspections)
    .where(and(eq(faiInspections.fileId, fileId), eq(faiInspections.orgId, orgId)))
    .get();
  const draft = draftCharacteristics(f.extractedText);
  const base = f.fileName.replace(/\.[A-Za-z0-9]{1,5}$/, "") || "drawing";
  const res = await balloonPdf(bytes, draft, {
    ...balloonOptions(draft, saved),
    title: balloonedTitle(base, saved?.parts),
  });
  if (!res) {
    throw badRequest(
      "This PDF could not be read for balloons (encrypted or damaged). Use the CSV and balloon by hand.",
    );
  }
  if (res.placements.length === 0 && scanned) {
    throw badRequest(
      "This drawing is a scan with no text layer, so balloons go where you click: on the first article screen, add each characteristic, click its place on the drawing and save, then download this again.",
    );
  }
  if (res.placements.length === 0) {
    throw badRequest(
      "None of the listed characteristics were found in this PDF's text layer (the drawing's text may be drawn as lines), so no balloons were placed. Use the CSV.",
    );
  }
  return {
    pdf: res.pdf,
    fileName: `${base}-ballooned.pdf`,
    placed: res.placements.length,
    unplaced: res.unplaced,
    byZone: res.byZone,
    byClick: res.byClick,
  };
}

/** Where the drawing's text puts the rows: zones by row number, and the added rows found. */
export interface DrawingPlaces {
  zones: Record<string, string>;
  /** Numbers of the inspector's added rows whose text was found (they get a balloon). */
  found: string[];
  /**
   * Row numbers (drafted or added) whose text was not found but whose typed zone is on the
   * border's grid, so their balloon goes in that zone.
   */
  byZone: string[];
  /** Row numbers (drafted or added) whose balloon goes where the inspector clicked. */
  byClick: string[];
  /** 0-based sheets (the first MAX_SAVED_GRIDS) with no zone grid from the text and none saved. */
  bordersUnread: number[];
  /** 0-based sheets whose zones come from a grid saved from the browser's read of the border. */
  bordersRead: number[];
}

/** Larger drawings are not read for zones on every sheet load (the balloons still read them). */
const ZONE_MAX_BYTES = 20 * 1024 * 1024;

/**
 * Each characteristic's drawing zone ("C4"), read from the zone labels of the drawing's border
 * (shared/drawing-zones.ts), for Form 3's Reference Location and the inspection screen, the
 * inspector's added rows included where their text is found (`found` lists those). Empty when
 * the file is not a PDF, has no zoned border the reader can see, or cannot be read: the zone is then
 * the inspector's to fill, as before. Never throws.
 */
export async function drawingZones(
  ctx: AppContext,
  orgId: string,
  file: { mimeType: string; r2Key: string; sizeBytes: number },
  draft: CharacteristicDraft,
  opts: BalloonOptions = {},
): Promise<DrawingPlaces> {
  const none: DrawingPlaces = {
    zones: {},
    found: [],
    byZone: [],
    byClick: [],
    bordersUnread: [],
    bordersRead: [],
  };
  if (file.mimeType !== "application/pdf" || file.sizeBytes > ZONE_MAX_BYTES) return none;
  const rows = draft.characteristics.length + (opts.added?.length ?? 0);
  if (!rows || !file.r2Key.startsWith(`orgs/${orgId}/`)) return none;
  try {
    const obj = await ctx.env.FILES.get(file.r2Key);
    if (!obj) return none;
    const layout = await readPdfLayout(new Uint8Array(await obj.arrayBuffer()));
    if (!layout) return none;
    // Zones are read for every drafted row, skipped ones included (the zone is still where the
    // text is); only the balloon is left off a skipped row.
    const added = opts.added ?? [];
    const result = placeBalloons(layout, draft, {
      added,
      locations: opts.locations,
      points: opts.points,
      grids: opts.grids,
    });
    const byZone = new Set(result.byZone);
    const byClick = new Set(result.byClick);
    const found = result.placements.filter((p) => !p.byZone && !p.byClick).map((p) => p.label);
    // Which sheets have no grid in their text: saved from the browser's read, or still unread.
    const saved = opts.grids ?? {};
    const bordersUnread: number[] = [];
    const bordersRead: number[] = [];
    for (let p = 0; p < Math.min(layout.pages.length, MAX_SAVED_GRIDS); p++) {
      if (zoneGrid(layout, p)) continue;
      if (saved[p]) bordersRead.push(p);
      else bordersUnread.push(p);
    }
    const rowsIn = (set: Set<string>) => [
      ...draft.characteristics.filter((c) => set.has(c.no.split(".")[0] ?? c.no)).map((c) => c.no),
      ...added.filter((a) => set.has(a.no)).map((a) => a.no),
    ];
    return {
      // A zone-placed balloon's zone is the one typed, already in the row: not offered back. A
      // clicked balloon's zone is where the inspector clicked, so it is offered.
      zones: zonesByNo(
        draft,
        { ...result, placements: result.placements.filter((p) => !p.byZone) },
        added,
      ),
      found: added.filter((a) => found.includes(a.no)).map((a) => a.no),
      byZone: rowsIn(byZone),
      byClick: rowsIn(byClick),
      bordersUnread,
      bordersRead,
    };
  } catch (e) {
    ctx.logger.warn("rfq.zones_failed", { error: String(e).slice(0, 200) });
    return none;
  }
}
