import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { importCounterCsv } from "../../packages/edge/src/counter-csv.js";
import { importSaleEventsFromCsv } from "../../packages/pos/src/importer.js";
import { syncInbox } from "../../packages/analytics/src/sync-inbox.js";
import { dailySummary } from "../../packages/analytics/src/report.js";

const root = join(import.meta.dirname, "..", "..");

// The product's one job, end to end with no hand-written JSON: a door counter's
// export and a till's export in, a day's conversion out. Expected numbers are
// summed by hand from the two fixtures: 30 entries (0+7+9+4+6+4), 3 receipts,
// EUR 1,038.00 (285+18, 95, 2x320).
test("a door-counter export and a POS export give the day's conversion rate", () => {
  const dir = mkdtempSync(join(tmpdir(), "rpi-e2e-"));
  try {
    const aggregatesDir = join(dir, "aggregates");
    const salesDir = join(dir, "sales");
    mkdirSync(aggregatesDir);
    mkdirSync(salesDir);
    const counter = importCounterCsv(
      readFileSync(join(root, "packages/edge/fixtures/sample-counter-export.csv"), "utf8"),
      "store-1",
      { dateOrder: "dmy" },
    );
    const pos = importSaleEventsFromCsv(readFileSync(join(root, "packages/pos/fixtures/sample-export.csv"), "utf8"), "store-1");
    assert.deepEqual([...counter.issues, ...pos.issues], []);
    for (const e of counter.events) writeFileSync(join(aggregatesDir, `${e.event_id}.json`), JSON.stringify(e));
    for (const e of pos.events) writeFileSync(join(salesDir, `${e.event_id}.json`), JSON.stringify(e));

    const dbPath = join(dir, "pilot.db");
    const synced = syncInbox({ dbPath, aggregatesDir, salesDir, archive: false });
    assert.equal(synced.aggregates, 12);
    // Syncing the same files again replaces rows: the entry count must not double.
    syncInbox({ dbPath, aggregatesDir, salesDir, archive: false });

    const day = dailySummary(dbPath, "2026-08-19", { storeId: "store-1" });
    assert.equal(day.entries, 30);
    assert.equal(day.purchases, 3);
    assert.equal(day.conversion_rate, 0.1);
    assert.equal(day.revenue_cents, 103800);
    assert.equal(day.revenue_per_entrant_cents, 3460);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
