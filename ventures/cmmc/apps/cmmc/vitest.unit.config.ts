// Fast unit tests in Node/happy-dom: pure logic (shared/, worker services) and React components.
import { globSync, readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { alias } from "./aliases.ts";

const include = ["src/**/*.test.{ts,tsx}", "test/unit/**/*.test.{ts,tsx}"];
const exclude = ["src/worker/**/*.worker.test.ts", "node_modules/**"];

// The component files (those whose docblock asks for happy-dom) run as their own project, so a
// reused worker never switches between Node and happy-dom: in PayApps the switch cost more than
// both halves together (docs/history/payapps-ocr-tests-perf-2026-11-29.md). Found by docblock, so
// a new component test needs nothing here.
const dom = include
  .flatMap((g) => globSync(g, { exclude }))
  .filter((f) => /@vitest-environment\s+happy-dom/.test(readFileSync(f, "utf8")));

export default defineConfig({
  resolve: { alias },
  test: {
    setupFiles: ["./test/unit/setup.ts"],
    css: false,
    // Reuse each Vitest worker across test files instead of spawning one per file (59 files).
    // Cold suite 7.0 s -> 4.5 s on 4 cores, same 513 tests
    // (docs/history/payapps-unit-tests-perf-2026-11-28.md). What this asks of a test file: undo
    // what it changes globally (vi.unstubAllGlobals after vi.stubGlobal) and pass in any order:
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
