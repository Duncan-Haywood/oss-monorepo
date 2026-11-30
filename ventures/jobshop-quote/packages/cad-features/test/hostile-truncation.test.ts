// Every upload format must finish on a cut-off or corrupted file: a parse that stops advancing hangs
// the Worker on one RFQ upload (red team, 2026-11-30: an unterminated "..." or .ENUM in a STEP file
// rewound the cursor to offset 0 and looped forever). This cuts real fixtures at many points, adds
// a lone quote, dot, bracket or comment opener at each cut, and requires every extraction to return
// or throw within a deadline. A synchronous loop cannot be stopped by node:test's timeout, so the
// cases run in a child process that the parent kills at the deadline.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { gunzipSync } from "node:zlib";

const FX = new URL("./fixtures/", import.meta.url);
const INDEX_URL = new URL("../src/index.ts", import.meta.url).href;
const INSERTS = ["", '"', ".", "'", "(", "/*", ";"];
const CUTS = 40;

const fixtures: { name: string; text: string }[] = [
  {
    name: "red_cube.step",
    text: readFileSync(new URL("public/cadquery-red_cube_blue_cylinder.step", FX), "utf8"),
  },
  { name: "genshi.dxf", text: readFileSync(new URL("public/cadquery-genshi.dxf", FX), "utf8") },
  {
    name: "block-faces.igs",
    text: gunzipSync(readFileSync(new URL("occt/block-faces.igs.gz", FX))).toString("latin1"),
  },
  {
    name: "cube.stl",
    text: `solid c\n${Array.from({ length: 12 }, (_, k) => `facet normal 0 0 1\nouter loop\nvertex ${k} 0 0\nvertex 0 ${k + 1} 0\nvertex 0 0 ${k + 2}\nendloop\nendfacet\n`).join("")}endsolid c\n`,
  },
];

describe("extractFeatures on cut-off and corrupted uploads", () => {
  for (const fx of fixtures) {
    it(`${fx.name}: every cut finishes (${CUTS} cuts x ${INSERTS.length} inserts x 2 starts)`, () => {
      const cases: string[] = [];
      for (let k = 1; k <= CUTS; k++) {
        const at = Math.floor((fx.text.length * k) / (CUTS + 1));
        for (const ins of INSERTS) {
          const bad = fx.text.slice(0, at) + ins + fx.text.slice(at + 1);
          // A file that opens with a closer and drops the header's ENDSEC: a parser that rewinds to
          // offset 0 reads that start "fine" and runs into the same statement again, forever.
          cases.push(bad, `);${bad.replace("ENDSEC;", "")}`);
        }
      }
      // Also the head alone at each cut, as a truncated upload arrives.
      for (let k = 1; k <= CUTS; k++)
        cases.push(fx.text.slice(0, Math.floor((fx.text.length * k) / (CUTS + 1))));
      const code = `import { extractFeatures } from ${JSON.stringify(INDEX_URL)};
let t = ""; process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (t += c));
process.stdin.on("end", () => {
  const { name, cases } = JSON.parse(t);
  let slowest = 0;
  for (const c of cases) {
    const t0 = performance.now();
    try { extractFeatures(c, name); } catch {}
    slowest = Math.max(slowest, performance.now() - t0);
  }
  process.stdout.write(String(slowest));
});`;
      const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
        input: JSON.stringify({ name: fx.name, cases }),
        encoding: "utf8",
        timeout: 60_000,
        maxBuffer: 1 << 20,
      });
      assert.equal(
        r.error,
        undefined,
        `${fx.name}: an extraction did not finish (hung or > 60 s in total)`,
      );
      assert.equal(r.status, 0, r.stderr);
      assert.ok(Number(r.stdout) < 2000, `${fx.name}: slowest case took ${r.stdout} ms`);
    });
  }
});
