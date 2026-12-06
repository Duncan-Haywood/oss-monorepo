import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildSampleAggregateEvent } from "./sample.js";
import { importCounterCsv, type CounterImportOptions } from "./counter-csv.js";

const storeId = process.env.STORE_ID ?? "pilot-leather-01";
const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const outDir = resolve("data/aggregates/outbox");

const counterFile = flag("--counter-csv");
if (args.includes("--counter-csv")) {
  if (!counterFile) {
    console.error("Edge ingest: --counter-csv requires a path, e.g. --counter-csv counter-export.csv");
    process.exit(1);
  }
  const dateOrder = flag("--date-order");
  if (dateOrder !== undefined && dateOrder !== "dmy" && dateOrder !== "mdy") {
    console.error("Edge ingest: --date-order must be dmy or mdy");
    process.exit(1);
  }
  const interval = flag("--interval");
  const options: CounterImportOptions = {
    timeZone: flag("--tz") ?? process.env.STORE_TZ,
    ...(interval !== undefined ? { intervalMinutes: Number(interval) } : {}),
    ...(dateOrder ? { dateOrder } : {}),
    ...(flag("--zone") ? { zoneId: flag("--zone") } : {}),
  };
  const { events, issues } = importCounterCsv(readFileSync(resolve(counterFile), "utf8"), storeId, options);
  for (const issue of issues) {
    console.warn(`Edge ingest: skipped row ${issue.rowNumber}: ${issue.reason}`);
  }
  mkdirSync(outDir, { recursive: true });
  for (const event of events) {
    writeFileSync(resolve(outDir, `aggregate_${event.event_id}.json`), JSON.stringify(event, null, 2));
  }
  const entries = events.filter((e) => e.metric === "entry").reduce((sum, e) => sum + e.value, 0);
  console.log(
    `Wrote ${events.length} aggregate(s), ${entries} entries, from ${counterFile} (${issues.length} row(s) skipped) to ${outDir}`,
  );
  process.exit(issues.length > 0 && events.length === 0 ? 1 : 0);
}

if (!args.includes("--sample")) {
  console.error(
    "Edge ingest: the RTSP camera is not connected. Use --counter-csv <file> for a door counter's export, or --sample for a test event.",
  );
  process.exit(0);
}

const event = buildSampleAggregateEvent(storeId, new Date());

mkdirSync(outDir, { recursive: true });
const path = resolve(outDir, `aggregate_${event.event_id}.json`);
writeFileSync(path, JSON.stringify(event, null, 2));
console.log(`Wrote sample aggregate: ${path}`);
