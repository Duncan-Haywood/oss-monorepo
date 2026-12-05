// ISO 2768 at the drawing's own dimensions: the RFQ detail carries each metric drawing PDF's
// untoleranced dimensions read from its text (shared/drawing-sizes.ts), so the RFQ review and the
// quote line read a title block's general class at them. An inch drawing and a CAD file carry none.

import type { RfqDetailDto } from "@shared/api";
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

const METRIC = `DWG NO: PLT-7 REV A
DIMENSIONS IN MM
UNLESS OTHERWISE SPECIFIED: ISO 2768-m
Ø12
80
25 ±0,1   40`;

const INCH = `DWG NO: BRK-1001 REV B
UNLESS OTHERWISE SPECIFIED: .XXX ±.005
3.250
1.500`;

describe("drawing sizes on the RFQ detail", () => {
  it("lists a metric drawing's untoleranced dimensions, and none for an inch drawing or CAD", async () => {
    const t = await setupTenant();
    const form = new FormData();
    form.set("subject", "RFQ - plate");
    form.set("bodyText", "Please quote PLT-7, qty 10.");
    form.append("files", new File([METRIC], "PLT-7.pdf", { type: "application/pdf" }));
    form.append("files", new File([INCH], "BRK-1001.pdf", { type: "application/pdf" }));
    form.append(
      "files",
      new File(["ISO-10303-21;"], "PLT-7.step", { type: "application/octet-stream" }),
    );
    const created = await json<RfqDetailDto>(
      api(t.path("/rfqs"), { method: "POST", as: t.userId, body: form }),
      201,
    );
    const rfq = await json<RfqDetailDto>(api(t.path(`/rfqs/${created.id}`), { as: t.userId }), 200);
    const byName = (n: string) => rfq.files.find((f) => f.fileName === n)?.drawingSizes;
    expect(byName("PLT-7.pdf")?.map((s) => [s.label, s.mm])).toEqual([
      ["Ø12 mm dimension (text line 4)", 12],
      ["40 mm dimension (text line 6)", 40],
      ["80 mm dimension (text line 5)", 80],
    ]);
    expect(byName("BRK-1001.pdf")).toEqual([]);
    expect(byName("PLT-7.step")).toEqual([]);
  });
});
