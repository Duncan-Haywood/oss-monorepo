# @retail-pilot/edge

Door counts in. Emits `AggregateEvent` only: counts, never images or identifiers.

## A people counter's CSV export

```bash
pnpm exec tsx packages/edge/src/cli.ts --counter-csv counter-export.csv --date-order dmy [--tz Europe/Rome] [--interval 60] [--zone door_main]
```

Writes one `entry` (and, with an out column, one `exit`) event per interval to
`data/aggregates/outbox/`; `analytics sync` loads them. Columns are found by
name, English or Italian (`counter-csv.ts`, `COLUMN_ALIASES`). Example:
`fixtures/sample-counter-export.csv` (made-up numbers).

## Camera

The RTSP door-camera ingest is not built. `--sample` writes one synthetic
entry (tagged `model: "stub"`, left out of real reports) for pipeline checks.
