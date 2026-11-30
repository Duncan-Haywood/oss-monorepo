import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// GitHub Actions expands `${{ ... }}` everywhere in a `run:` script, comments
// included, before the shell sees it. A workflow_dispatch input or other
// github.* context data placed there is script injection (code-scanning
// alerts #1630-#1639 were a comment that spelled the expression out). Such
// values belong in `env:` and are read as "$VAR".
const WORKFLOWS = path.resolve(__dirname, "../../.github/workflows");
const UNTRUSTED = /\$\{\{[^}]*\bgithub\.(event|head_ref)\b/;

function runScripts(source: string): { line: number; text: string }[] {
  const lines = source.split("\n");
  const out: { line: number; text: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const indent = m[1].length;
    if (!/^[|>]/.test(m[2])) {
      out.push({ line: i + 1, text: m[2] });
      continue;
    }
    for (let j = i + 1; j < lines.length; j++) {
      const l = lines[j];
      if (l.trim() !== "" && l.length - l.trimStart().length <= indent) break;
      out.push({ line: j + 1, text: l });
    }
  }
  return out;
}

describe("workflow run: scripts", () => {
  const files = readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f));

  it("finds the workflows", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it("flags an expression even inside a shell comment", () => {
    const sample = "    steps:\n      - run: |\n          # ${{ github.event.inputs.x }}\n          echo ok\n";
    expect(runScripts(sample).some((r) => UNTRUSTED.test(r.text))).toBe(true);
  });

  for (const file of files) {
    it(`${file} keeps github.event data out of run: scripts`, () => {
      const source = readFileSync(path.join(WORKFLOWS, file), "utf8");
      const hits = runScripts(source)
        .filter((r) => UNTRUSTED.test(r.text))
        .map((r) => `${file}:${r.line}: ${r.text.trim()}`);
      expect(hits).toEqual([]);
    });
  }
});
