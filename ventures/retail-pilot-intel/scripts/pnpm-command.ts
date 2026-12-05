/**
 * Resolve how to launch pnpm without a shell.
 *
 * On Windows pnpm is a `.cmd` shim, which Node refuses to spawn unless
 * `shell: true` (CVE-2024-27980). A shell re-parses the arguments and inherits
 * shell settings, so instead we run pnpm's own JavaScript entry point with the
 * current Node: under `pnpm run ci`, pnpm sets `npm_execpath` to that file.
 * Outside pnpm on POSIX, the `pnpm` binary is spawned directly (no shell).
 */
export interface Spawnable {
  file: string;
  args: string[];
}

export function pnpmCommand(
  args: string[],
  env: Record<string, string | undefined> = process.env,
  platform: string = process.platform,
  nodePath: string = process.execPath,
): Spawnable {
  const execPath = env.npm_execpath;
  if (execPath && /pnpm(\.c?js)?$/i.test(execPath.replace(/\\/g, "/").split("/").pop() ?? "")) {
    // A JS entry (pnpm.cjs / pnpm.js) runs under Node; a native pnpm binary runs directly.
    if (/\.c?js$/i.test(execPath)) return { file: nodePath, args: [execPath, ...args] };
    return { file: execPath, args };
  }
  if (platform === "win32") {
    throw new Error(
      "Run this through pnpm (`pnpm run ci`): on Windows pnpm is a .cmd shim that cannot be spawned without a shell.",
    );
  }
  return { file: "pnpm", args };
}
