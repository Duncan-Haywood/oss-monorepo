// Red team, 2026-12-01: four sheet importers each kept their own "blank cell" list ("", "-", "–"),
// so an em dash or a minus sign failed a whole row. They now share isBlankCell(); this keeps a fifth
// importer from growing its own list again.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = new URL("./", import.meta.url);
// The sheet importers (a sign check such as fai-characteristics' "-" is not a blank cell).
const sources = readdirSync(dir).filter((f) => f.endsWith("-import.ts"));

describe("blank cells", () => {
  it("every sheet importer reads a dash-only cell through isBlankCell, not its own dash list", () => {
    const own = sources.filter((f) => {
      const src = readFileSync(new URL(f, dir), "utf8");
      // A comparison or set member that is a lone hyphen or en dash string.
      return /(===|!==|==)\s*"[-–]"|"[-–]"\s*(===|!==)|new Set\(\[[^\]]*"[-–]"/.test(src);
    });
    expect(own).toEqual([]);
  });
});
