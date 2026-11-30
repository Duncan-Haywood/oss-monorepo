/**
 * TypeScript CI orchestrator — single entry for local and GitHub Actions.
 */
import { spawnSync } from "node:child_process";
import { accessSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pnpmCommand } from "./pnpm-command.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function pnpm(args: string[]): void {
  console.log(`\n▶ pnpm ${args.join(" ")}`);
  // No shell: arguments go to pnpm as argv on every platform (see pnpm-command.ts).
  const { file, args: argv } = pnpmCommand(args);
  const result = spawnSync(file, argv, { cwd: root, stdio: "inherit" });
  if (result.error) {
    console.error(`could not start ${file}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function requireNode22(): void {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < 22) {
    console.error(
      `Node ${process.versions.node} detected; bootstrap requires Node 22+ (node:sqlite).`,
    );
    console.error("Install Node 22 (see .nvmrc) and re-run pnpm run ci.");
    process.exit(1);
  }
}

const steps: Array<() => void> = [
  () => pnpm(["run", "typecheck"]),
  () => pnpm(["run", "lint"]),
  () => pnpm(["run", "test"]),
  () => pnpm(["run", "build"]),
  () => {
    requireNode22();
    pnpm(["run", "bootstrap"]);
  },
  () => {
    const cvIndex = join(root, "apps/docs/src/pages/commercial-viability/index.ts");
    accessSync(cvIndex);
    console.log(`✓ Commercial viability TSX pages present: ${cvIndex}`);
  },
  () => {
    const docsDist = join(root, "apps/docs/dist/index.html");
    accessSync(docsDist);
    console.log(`✓ Docs build present: ${docsDist}`);
  },
  () => {
    const portalDist = join(root, "apps/portal/dist/index.html");
    accessSync(portalDist);
    console.log(`✓ Portal build present: ${portalDist}`);
  },
];

for (const step of steps) {
  step();
}

console.log("\n✓ CI pipeline passed");
