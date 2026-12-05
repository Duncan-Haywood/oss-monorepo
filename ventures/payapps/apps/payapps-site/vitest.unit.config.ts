// Fast unit tests in Node: plans, page/SEO output, form validation, tokens.
import { defineConfig } from "vitest/config";
import { alias } from "./aliases.ts";

export default defineConfig({
  resolve: { alias },
  test: {
    include: ["src/**/*.test.ts", "test/unit/**/*.test.ts"],
    environment: "node",
    // One worker per core, reused across test files, instead of a fresh worker per file. Same change
    // as the app's own unit suite; timings in docs/history/front-door-site-unit-tests-perf-2026-11-30.md.
    // What this asks of a test file: undo any global change it makes (stubs, spies, env) and pass in
    // any order (`--sequence.shuffle.files` must pass too).
    isolate: false,
  },
});
