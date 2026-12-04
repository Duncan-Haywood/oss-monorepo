// Every CLI report flag on four plan shapes (the example, one wall, no openings, tiny and huge walls)
// must finish without a raw JavaScript error or a hang. Found no defect when first run (2026-11-05);
// kept as a regression net for the 30 flags. Invented plans only.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { Worker } from "node:worker_threads";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir, availableParallelism } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, "cli.mjs");
const example = JSON.parse(spawnSync("node", [cli, "--example"], { encoding: "utf8" }).stdout);
const dir = mkdtempSync(join(tmpdir(), "wft-sweep-"));
const clone = (x) => JSON.parse(JSON.stringify(x));
const shapes = {
  example,
  oneWall: { ...clone(example), walls: [{ ...clone(example.walls[0]), openings: [], tees: [] }] },
  noOpenings: { ...clone(example), walls: example.walls.map((w) => ({ ...w, openings: [] })) },
  tiny: { ...clone(example), walls: example.walls.map((w) => ({ ...w, length: 24, openings: [], tees: [] })) },
};
const flags = ["--floor", "--deck", "--stairs", "--roof", "--fasteners", "--ventilation", "--gutters", "--dormer",
  "--eaves", "--siding", "--electrical", "--drilling", "--trim", "--flooring", "--paint", "--openings",
  "--insulation", "--drywall", "--foundation", "--sheathing", "--budget", "--gang", "--headers", "--schedule",
  "--risk", "--drawings", "--proposal", "--panel-max=12ft", "--hvac", "--plumbing", "--wall-tile",
  "--fireblock", "--sensitivity", "--pull-lists", "--orders", "--compare"];

// At most 4 workers at once: on CI this file shares the runner's cores with the rest of the suite.
const LIMIT = Math.max(1, Math.min(4, availableParallelism()));

// perf, 2026-12-04: the 144 runs used to be 144 `node cli.mjs` children, ~100 ms each and most of
// it loading the CLI's 50-odd modules (12 s of CPU for this file). cli.mjs exports the same
// main(argv) its command line calls, returning { code, out }, so each worker loads the CLI once
// and calls main for every run handed to it. What the check sees is unchanged: the text the CLI
// would print (out), or the stack an uncaught throw would print. A run past its time limit
// terminates its worker (a sync hang cannot be interrupted any other way) and a fresh one takes
// the remaining runs. The command-line wrapper itself still runs once, for --example above.
const WORKER = `
const { parentPort, workerData } = require("node:worker_threads");
import(workerData.cli).then(({ main }) => {
  parentPort.on("message", (argv) => {
    let out;
    try { out = String(main(argv).out ?? ""); } catch (e) { out = (e && e.stack) || String(e); }
    parentPort.postMessage(out);
  });
  parentPort.postMessage(null);
});`;

function startWorker() {
  const w = new Worker(WORKER, { eval: true, workerData: { cli: pathToFileURL(cli).href } });
  const ready = new Promise((resolve, reject) => {
    w.once("message", resolve);
    w.once("error", reject);
  });
  return { w, ready };
}

// One run of main(argv) in worker `slot`: the printed text and whether it ran past `ms`.
async function run(slot, argv, ms) {
  if (!slot.worker) slot.worker = startWorker();
  const { w, ready } = slot.worker;
  await ready;
  return new Promise((resolve) => {
    const done = (r) => {
      clearTimeout(timer);
      w.off("message", onMessage);
      w.off("error", onError);
      resolve(r);
    };
    const onMessage = (out) => done({ text: out, timedOut: false });
    const onError = (e) => {
      slot.worker = null;
      done({ text: (e && e.stack) || String(e), timedOut: false });
    };
    const timer = setTimeout(() => {
      slot.worker = null;
      w.terminate();
      done({ text: "", timedOut: true });
    }, ms);
    w.on("message", onMessage);
    w.on("error", onError);
    w.postMessage(argv);
  });
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    const slot = { worker: null };
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(slot, items[i]);
    }
    if (slot.worker) await slot.worker.w.terminate();
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

for (const [name, plan] of Object.entries(shapes)) {
  const file = join(dir, `${name}.json`);
  writeFileSync(file, JSON.stringify(plan));
  test(`cli flags on ${name} plan show no raw errors`, async () => {
    // The 36 runs are independent, so a few run at once (perf, 2026-11-13: one after another
    // they took 12 s). Results are checked in flag order afterwards, so the first failing flag
    // is still the one reported.
    const results = await mapLimit(flags, LIMIT, (slot, flag) => run(slot, [file, flag], 60000));
    flags.forEach((flag, i) => {
      const r = results[i];
      assert.ok(!r.timedOut, `${flag} hung`);
      const text = r.text;
      assert.ok(!/(TypeError|RangeError|ReferenceError)|\n\s+at .*\.mjs:\d+/.test(text), `${flag} raw error: ${text.slice(0, 200)}`);
    });
  });
}
