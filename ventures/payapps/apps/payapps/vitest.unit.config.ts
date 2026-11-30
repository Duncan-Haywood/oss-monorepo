// Fast unit tests in Node/happy-dom: pure logic (pay-app math, CSV, PDF) and React components.
import { globSync, readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { alias } from "./aliases.ts";

const include = ["src/**/*.test.{ts,tsx}", "test/unit/**/*.test.{ts,tsx}"];
const exclude = ["src/worker/**/*.worker.test.ts", "node_modules/**"];

// The component files: those that ask for happy-dom in their docblock. They run as their own
// project, so a reused worker never switches between Node and happy-dom. Mixed in one pool, the
// switch cost more than both halves together: 48 happy-dom files alone 2.8 s, the 136 Node files
// alone 3.0 s, all 184 mixed 13 s (docs/history/payapps-ocr-tests-perf-2026-11-29.md). A file
// that asks for happy-dom is found by its docblock, so a new component test needs nothing here.
const dom = include
  .flatMap((g) => globSync(g, { exclude }))
  .filter((f) => /@vitest-environment\s+happy-dom/.test(readFileSync(f, "utf8")));

export default defineConfig({
  resolve: { alias },
  test: {
    setupFiles: ["./test/unit/setup.ts"],
    css: false,
    // Reuse each Vitest worker (and its environment) across test files instead of spawning one per
    // file, ~163 ms spawn + environment set-up each. Measured 2026-11-28 at 164 files and 1,576
    // tests: cold suite 26.8 s -> 19.1 s on 4 cores (docs/history/payapps-unit-tests-perf-2026-11-28.md;
    // the suite has grown since, so the counts are that day's, not today's). What this asks of a
    // test file: undo what it changes globally (every vi.stubGlobal has a vi.unstubAllGlobals in
    // afterEach; the setup's cleanup() unmounts React trees), and pass in any order:
    // `--sequence.shuffle.files` must pass too.
    isolate: false,
    projects: [
      {
        extends: true,
        test: { name: "node", include, exclude: [...exclude, ...dom], environment: "node" },
      },
      { extends: true, test: { name: "dom", include: dom, environment: "happy-dom" } },
    ],
  },
});
