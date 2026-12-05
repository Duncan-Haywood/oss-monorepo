import { mkdirSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type { AggregateEvent, SaleEvent } from "@retail-pilot/schemas";
import { DEFAULT_DB, insertAggregate, insertSale, openDb } from "./db.js";

export interface SyncRejection {
  file: string;
  reason: string;
}

export interface SyncResult {
  aggregates: number;
  sales: number;
  /** Files that could not be parsed or inserted; they stay in the inbox. */
  rejected: SyncRejection[];
}

export function syncInbox(options: {
  dbPath?: string;
  aggregatesDir?: string;
  salesDir?: string;
  aggregatesArchiveDir?: string;
  salesArchiveDir?: string;
  archive?: boolean;
}): SyncResult {
  const dbPath = options.dbPath ?? DEFAULT_DB;
  const aggregatesDir = resolve(
    options.aggregatesDir ?? "data/aggregates/outbox",
  );
  const salesDir = resolve(options.salesDir ?? "data/pos/inbox");
  const archive = options.archive ?? true;
  const aggregatesArchiveDir = resolve(
    options.aggregatesArchiveDir ?? join(aggregatesDir, "..", "archive"),
  );
  const salesArchiveDir = resolve(
    options.salesArchiveDir ?? join(salesDir, "..", "archive"),
  );
  const db = openDb(dbPath);

  let aggregates = 0;
  let sales = 0;
  const rejected: SyncRejection[] = [];

  // One unreadable file is named and left in the inbox (not archived), and the
  // rest still sync: before 2026-12-01 a single malformed file threw out of the
  // loop with a bare SyntaxError that did not say which file it was.
  const each = (dir: string, archiveDir: string, insert: (event: unknown) => void): number => {
    let count = 0;
    for (const file of listJson(dir)) {
      let event: unknown;
      try {
        event = JSON.parse(readFileSync(file, "utf8"));
        insert(event);
      } catch (error) {
        rejected.push({ file, reason: error instanceof Error ? error.message : String(error) });
        continue;
      }
      count++;
      if (archive) archiveFile(file, archiveDir);
    }
    return count;
  };

  try {
    aggregates = each(aggregatesDir, aggregatesArchiveDir, (e) => insertAggregate(db, e as AggregateEvent));
    sales = each(salesDir, salesArchiveDir, (e) => insertSale(db, e as SaleEvent));
  } finally {
    db.close();
  }

  return { aggregates, sales, rejected };
}

function listJson(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => resolve(dir, f));
  } catch {
    return [];
  }
}

function archiveFile(file: string, archiveDir: string): void {
  mkdirSync(archiveDir, { recursive: true });
  renameSync(file, join(archiveDir, basename(file)));
}
