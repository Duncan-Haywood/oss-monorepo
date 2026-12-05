// The layout invariants of test/unit/pdf-layout.ts over the other PDFs a customer sends out: every
// lien waiver form of every state (statutory, generic and alternative, filled with long sample
// values). Its first run found the Missouri residential form's "Name of person signing:" label
// printing over the signer's name: a waiver nobody can read is one an owner can refuse.

import { allForms, render, US_STATES } from "@lien-waivers";
import { waiverPdf } from "@worker/services/export/waiver-pdf";
import { describe, expect, it } from "vitest";
import { layoutProblems, pdfLayout } from "./pdf-layout";

describe("lien waiver PDF layout, every state and form", () => {
  it("keeps every text run on the page and apart, and no box across another", () => {
    const problems: string[] = [];
    let rendered = 0;
    for (const state of US_STATES) {
      for (const form of allForms(state)) {
        const data = Object.fromEntries(
          form.fields.map((f) => [
            f.key,
            f.type === "money"
              ? 123_456_789
              : f.type === "date"
                ? "2026-11-26"
                : `Example ${f.label} for a long project name, suite 400`,
          ]),
        );
        const r = render(form, data);
        if (!r.ok) continue;
        rendered++;
        const l = pdfLayout(() => waiverPdf(r.document));
        for (const p of layoutProblems(l)) problems.push(`${state} ${form.id}: ${p}`);
      }
    }
    expect(rendered).toBeGreaterThan(150);
    expect(problems.slice(0, 20)).toEqual([]);
  });
});
