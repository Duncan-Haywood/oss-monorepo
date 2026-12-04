import { createHash } from "node:crypto";
import type { AggregateEvent, AggregateMetric } from "@retail-pilot/schemas";
import { parseCsv, detectDelimiter } from "@retail-pilot/pos/csv";
import { DEFAULT_POS_TIME_ZONE, posTimeToUtcIso } from "@retail-pilot/pos/importer";

/**
 * Door-counter CSV import: turns the interval export a beam, thermal or
 * stereo people counter already produces (one row per interval: when, how
 * many in, how many out) into `entry` and `exit` AggregateEvents, so a store
 * gets a real conversion rate without the (not yet built) camera ingest.
 *
 * Before 2026-12-04 the only way to get entries into the database was to write
 * AggregateEvent JSON by hand (quality re-audit 2026-12-01, defect 0).
 *
 * Counters do not share a format, so columns are found by name, in English
 * or Italian, case- and accent-insensitive (see COLUMN_ALIASES). The interval
 * is either one date-time column, or a date column plus a time column; the
 * time may be a range ("09:00-10:00"), which also gives the interval's end.
 * Otherwise the end is the next `intervalMinutes` (default 60). Dates are ISO
 * (2026-08-19) or, with `dateOrder`, day/month/year or month/day/year with
 * "/", "." or "-": a slash date without `dateOrder` is refused, because
 * 03/04 is 3 April in Italy and March 4 in the US.
 *
 * Only counts are imported: no image, no identifier, nothing about a person.
 */

export interface CounterImportOptions {
  /** IANA zone for times without a UTC offset (default Europe/Rome). */
  timeZone?: string;
  /** Interval length when the export has no end column or time range (default 60). */
  intervalMinutes?: number;
  /** How to read slash or dot dates. Required for them; ISO dates need nothing. */
  dateOrder?: "dmy" | "mdy";
  /** Door or zone id for rows with no door column (default door_main). */
  zoneId?: string;
}

export interface CounterImportIssue {
  rowNumber: number;
  reason: string;
}

export interface CounterImportResult {
  events: AggregateEvent[];
  issues: CounterImportIssue[];
}

type Role = "start" | "end" | "date" | "time" | "in" | "out" | "zone" | "store";

/** Normalised header names (lowercase, no accents, non-alphanumerics as "_") for each role. */
const COLUMN_ALIASES: Record<Role, string[]> = {
  start: ["start", "bucket_start", "start_time", "interval_start", "period_start", "from", "datetime", "date_time", "timestamp", "inizio", "data_ora", "dalle"],
  end: ["end", "bucket_end", "end_time", "interval_end", "period_end", "to", "fine", "alle"],
  date: ["date", "day", "data", "giorno"],
  time: ["time", "hour", "interval", "period", "ora", "orario", "fascia_oraria"],
  in: ["in", "ins", "entries", "entry", "enters", "entered", "entrances", "visitors_in", "count_in", "people_in", "ingressi", "entrate", "entrati"],
  out: ["out", "outs", "exits", "exit", "exited", "visitors_out", "count_out", "people_out", "uscite", "usciti"],
  zone: ["door", "zone", "zone_id", "door_id", "entrance", "sensor", "device", "porta", "varco", "sensore"],
  store: ["store_id", "store", "site", "location", "negozio", "punto_vendita"],
};

export const DEFAULT_COUNTER_ZONE = "door_main";

function normaliseHeader(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Index of the column playing each role, or undefined. */
function mapColumns(header: string[]): Partial<Record<Role, number>> {
  const normalised = header.map(normaliseHeader);
  const found: Partial<Record<Role, number>> = {};
  for (const role of Object.keys(COLUMN_ALIASES) as Role[]) {
    for (const alias of COLUMN_ALIASES[role]) {
      const index = normalised.indexOf(alias);
      if (index !== -1) {
        found[role] = index;
        break;
      }
    }
  }
  return found;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const OTHER_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/;
const CLOCK = /^(\d{1,2})(?:[:.](\d{2}))?(?:[:.](\d{2}))?$/;

/** A date cell as YYYY-MM-DD, or an error message. */
function readDate(raw: string, dateOrder: CounterImportOptions["dateOrder"]): string | { error: string } {
  const value = raw.trim();
  const iso = ISO_DATE.exec(value);
  if (iso) return value;
  const other = OTHER_DATE.exec(value);
  if (!other) return { error: `date is not YYYY-MM-DD or DD/MM/YYYY: "${raw}"` };
  if (!dateOrder) {
    return { error: `date "${raw}" needs --date-order dmy or mdy (03/04 is 3 April in Italy, March 4 in the US)` };
  }
  const [, a, b, y] = other;
  const [day, month] = dateOrder === "dmy" ? [a!, b!] : [b!, a!];
  const year = y!.length === 2 ? `20${y}` : y!;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** A clock cell as HH:MM:SS, or null. "24:00" is allowed only as an end. */
function readClock(raw: string, allow24 = false): string | null {
  const m = CLOCK.exec(raw.trim());
  if (!m) return null;
  const [h, mi = "00", s = "00"] = [Number(m[1]), m[2], m[3]];
  if (Number(mi) > 59 || Number(s) > 59) return null;
  if (h > 23 && !(allow24 && h === 24 && mi === "00" && s === "00")) return null;
  return `${String(h).padStart(2, "0")}:${mi}:${s}`;
}

/** A date-time cell ("2026-08-19 09:00", "19/08/2026 09:00") as a wall-time string, or an error. */
function readDateTime(raw: string, dateOrder: CounterImportOptions["dateOrder"]): string | { error: string } {
  const value = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return value; // ISO, maybe with an offset
  const [datePart, timePart, ...extra] = value.split(/\s+/);
  if (!datePart || extra.length > 0) return { error: `not a date-time: "${raw}"` };
  const date = readDate(datePart, dateOrder);
  if (typeof date !== "string") return date;
  const clock = readClock(timePart ?? "0");
  if (!clock) return { error: `time is not HH:MM: "${raw}"` };
  return `${date}T${clock}`;
}

/** Wall-clock "YYYY-MM-DDTHH:MM:SS" plus 24:00 handling, to a UTC ISO instant. */
function wallToUtc(wall: string, timeZone: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})T24:00:00$/.exec(wall);
  if (m) {
    const next = new Date(`${m[1]}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return posTimeToUtcIso(`${next.toISOString().slice(0, 10)}T00:00:00`, timeZone);
  }
  return posTimeToUtcIso(wall, timeZone);
}

/** Integer count from a cell; blank is null; anything else not a non-negative integer is an error. */
function readCount(raw: string | undefined): number | null | { error: string } {
  const value = (raw ?? "").trim();
  if (value === "") return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) return { error: `count must be a whole number of people, got "${raw}"` };
  return n;
}

/**
 * A stable, UUID-shaped id for one store, door, metric and interval start, so
 * importing the same export twice (or an export that overlaps last week's)
 * replaces rows instead of double-counting entries.
 */
export function counterEventId(storeId: string, zoneId: string, metric: AggregateMetric, bucketStartUtc: string): string {
  const hex = createHash("sha256").update(`counter ${storeId} ${zoneId} ${metric} ${bucketStartUtc}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${((parseInt(hex[16]!, 16) & 3) | 8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function importCounterCsv(
  csvText: string,
  defaultStoreId: string,
  options: CounterImportOptions = {},
): CounterImportResult {
  const timeZone = options.timeZone ?? DEFAULT_POS_TIME_ZONE;
  new Intl.DateTimeFormat("en-US", { timeZone }); // throws RangeError on an unknown zone
  const intervalMinutes = options.intervalMinutes ?? 60;
  if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1 || intervalMinutes > 1440) {
    throw new RangeError(`intervalMinutes must be a whole number from 1 to 1440, got ${intervalMinutes}`);
  }
  const defaultZone = options.zoneId ?? DEFAULT_COUNTER_ZONE;

  const clean = csvText.startsWith("\uFEFF") ? csvText.slice(1) : csvText;
  const rows = parseCsv(clean, detectDelimiter(clean));
  const issues: CounterImportIssue[] = [];
  if (rows.length === 0) return { events: [], issues };

  const [header, ...body] = rows;
  const col = mapColumns(header!);
  const hasWhen = col.start !== undefined || col.date !== undefined;
  if (!hasWhen || col.in === undefined) {
    const missing = [!hasWhen ? "a start or date column" : null, col.in === undefined ? "an in/entries column" : null]
      .filter(Boolean)
      .join(" and ");
    issues.push({ rowNumber: 1, reason: `header has no ${missing}; found: ${header!.join(", ")}` });
    return { events: [], issues };
  }

  const events: AggregateEvent[] = [];
  const seen = new Map<string, number>();
  const cell = (cols: string[], role: Role): string | undefined =>
    col[role] === undefined ? undefined : (cols[col[role]!] ?? "").trim();

  body.forEach((cols, index) => {
    const rowNumber = index + 2;
    if (cols.every((c) => c.trim() === "")) return;
    const reject = (reason: string): void => {
      issues.push({ rowNumber, reason });
    };

    // When the interval starts, and maybe ends, as wall-clock strings.
    let startWall: string;
    let endWall: string | undefined;
    const startCell = cell(cols, "start");
    if (startCell) {
      const start = readDateTime(startCell, options.dateOrder);
      if (typeof start !== "string") return reject(start.error);
      startWall = start;
    } else {
      const dateCell = cell(cols, "date");
      if (!dateCell) return reject("no start time and no date");
      const date = readDate(dateCell, options.dateOrder);
      if (typeof date !== "string") return reject(date.error);
      const timeCell = cell(cols, "time") ?? "";
      const range = /^(.+?)\s*[-–]\s*(.+)$/.exec(timeCell);
      const from = readClock(range ? range[1]! : timeCell || "0");
      if (!from) return reject(`time is not HH:MM or HH:MM-HH:MM: "${timeCell}"`);
      startWall = `${date}T${from}`;
      if (range) {
        const to = readClock(range[2]!, true);
        if (!to) return reject(`time range end is not HH:MM: "${timeCell}"`);
        endWall = `${date}T${to}`;
      }
    }
    const endCell = cell(cols, "end");
    if (endCell) {
      const clockOnly = readClock(endCell, true);
      if (clockOnly) {
        endWall = `${startWall.slice(0, 10)}T${clockOnly}`;
      } else {
        const end = readDateTime(endCell, options.dateOrder);
        if (typeof end !== "string") return reject(end.error);
        endWall = end;
      }
    }

    const startUtc = wallToUtc(startWall, timeZone);
    if (startUtc === null) return reject(`not a valid start time: "${startWall}"`);
    let endUtc: string | null;
    if (endWall !== undefined) {
      endUtc = wallToUtc(endWall, timeZone);
      if (endUtc === null) return reject(`not a valid end time: "${endWall}"`);
    } else {
      endUtc = new Date(Date.parse(startUtc) + intervalMinutes * 60000).toISOString();
    }
    if (Date.parse(endUtc) <= Date.parse(startUtc)) {
      return reject(`interval ends (${endUtc}) at or before it starts (${startUtc})`);
    }

    const entries = readCount(cell(cols, "in"));
    if (entries === null) return reject("in/entries is blank");
    if (typeof entries !== "number") return reject(entries.error);
    const exits = readCount(cell(cols, "out"));
    if (exits !== null && typeof exits !== "number") return reject(exits.error);

    const storeId = cell(cols, "store") || defaultStoreId;
    const zoneId = cell(cols, "zone") || defaultZone;
    const key = `${storeId} ${zoneId} ${startUtc}`;
    const earlier = seen.get(key);
    if (earlier !== undefined) {
      return reject(`same store, door and start as row ${earlier}; kept row ${earlier} so entries are not counted twice`);
    }
    seen.set(key, rowNumber);

    const make = (metric: AggregateMetric, value: number): AggregateEvent => ({
      event_id: counterEventId(storeId, zoneId, metric, startUtc),
      store_id: storeId,
      source: "door_counter",
      metric,
      zone_id: zoneId,
      bucket_start: startUtc,
      bucket_end: endUtc!,
      value,
      unit: "count",
      metadata: { importer: "counter-csv", version: "0.1.0" },
    });
    events.push(make("entry", entries));
    if (typeof exits === "number") events.push(make("exit", exits));
  });

  return { events, issues };
}
