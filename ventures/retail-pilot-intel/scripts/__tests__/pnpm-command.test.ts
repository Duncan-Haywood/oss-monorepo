import { test } from "node:test";
import assert from "node:assert/strict";
import { pnpmCommand } from "../pnpm-command.ts";

test("runs pnpm's JS entry with node when npm_execpath points at pnpm.cjs", () => {
  const cmd = pnpmCommand(["run", "lint"], { npm_execpath: "C:\\pnpm\\bin\\pnpm.cjs" }, "win32", "C:\\node.exe");
  assert.deepEqual(cmd, { file: "C:\\node.exe", args: ["C:\\pnpm\\bin\\pnpm.cjs", "run", "lint"] });
});

test("runs a native pnpm binary directly", () => {
  const cmd = pnpmCommand(["run", "test"], { npm_execpath: "/usr/local/bin/pnpm" }, "linux", "/node");
  assert.deepEqual(cmd, { file: "/usr/local/bin/pnpm", args: ["run", "test"] });
});

test("ignores an npm_execpath that is not pnpm (e.g. npm-cli.js)", () => {
  const cmd = pnpmCommand(["run", "build"], { npm_execpath: "/usr/lib/node_modules/npm/bin/npm-cli.js" }, "linux");
  assert.deepEqual(cmd, { file: "pnpm", args: ["run", "build"] });
});

test("refuses on Windows without pnpm rather than falling back to a shell", () => {
  assert.throws(() => pnpmCommand(["run", "ci"], {}, "win32"), /cannot be spawned without a shell/);
});

test("no command ever asks for a shell: arguments stay a separate argv", () => {
  const cmd = pnpmCommand(["run", "x; rm -rf /"], {}, "linux");
  assert.deepEqual(cmd.args, ["run", "x; rm -rf /"]);
});
