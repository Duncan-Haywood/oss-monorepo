// xmlText, and a guard over every XML writer in PayApps: each one runs its text through xmlText or
// strips the characters XML 1.0 cannot carry itself. Without it, a name pasted from Word (U+000B)
// makes the whole state certified payroll upload unreadable to the agency (red team, 2026-12-05:
// wa-cpr, ny-cpr and ca-ecpr all escaped markup and passed the control characters through).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { xmlText } from "./xml-text";

describe("xmlText", () => {
  it("escapes markup and keeps tab, line feed and carriage return", () => {
    expect(xmlText(`A & B <c> "d" 'e'`)).toBe("A &amp; B &lt;c&gt; &quot;d&quot; &apos;e&apos;");
    expect(xmlText("a\tb\nc\rd")).toBe("a\tb\nc\rd");
  });

  it("turns each character XML 1.0 cannot carry into a space, keeping the length", () => {
    const bad = "\u0000\u0001\u0008\u000b\u000c\u000e\u001f￾￿";
    expect(xmlText(`x${bad}y`)).toBe(`x${" ".repeat(bad.length)}y`);
    expect(xmlText("Café — Ñandú")).toBe("Café — Ñandú");
  });
});

const SRC = join(__dirname, "..");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "node_modules" ? [] : sources(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

describe("XML writers", () => {
  const writers = sources(SRC).filter((f) => readFileSync(f, "utf8").includes("<?xml version"));

  it("finds the known writers", () => {
    expect(writers.length).toBeGreaterThanOrEqual(4);
  });

  it.each(writers.map((f) => [relative(SRC, f), f]))("%s keeps text XML 1.0 can carry", (_, f) => {
    const src = readFileSync(f, "utf8");
    const usesHelper = /from "\.{1,2}\/(?:[\w-]+\/)*xml-text"/.test(src);
    const stripsItself = src.includes("\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f");
    expect(usesHelper || stripsItself).toBe(true);
  });
});
