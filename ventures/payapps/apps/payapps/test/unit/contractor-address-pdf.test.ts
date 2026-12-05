// The company's saved address and phone under "From (contractor)" on the G702 summary (and, through
// the same helper, the change order request): both when they fit, the address alone when they do
// not, nothing when neither is saved, and inside the parties box above the next row's labels.
import { contactLine } from "@shared/company-contact";
import { applicationPdf } from "@worker/services/export/application-pdf";
import { textWidth, toPdfText } from "@worker/services/export/pdf";
import { describe, expect, it } from "vitest";
import { sampleDocument } from "./fixtures";

const decode = (b: Uint8Array) => new TextDecoder().decode(b);
const shown = (line: string) => `(${toPdfText(line).replace(/[()\\]/g, (c) => `\\${c}`)}) Tj`;

function summaryOps(pdf: string): string {
  const streams = [...pdf.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => m[1] ?? "");
  const page = streams.find((s) => s.includes("Contractor's Application for Payment"));
  if (!page) throw new Error("no summary page");
  return page;
}

/** The baseline (PDF units from the bottom) of the first text op that shows `line`. */
function baseline(ops: string, line: string): number {
  const i = ops.indexOf(shown(line));
  if (i < 0) throw new Error(`not shown: ${line}`);
  const m = [...ops.slice(0, i).matchAll(/ ([\d.]+) ([\d.]+) Td /g)].at(-1);
  return Number(m?.[2]);
}

function g702(contractor: { mailingAddress?: string | null; phone?: string | null }) {
  const data = sampleDocument();
  data.contractor = { ...data.contractor, ...contractor };
  return summaryOps(decode(applicationPdf(data)));
}

describe("contactLine", () => {
  it("puts the address on one line and the phone after it", () => {
    expect(
      contactLine({
        mailingAddress: " 12 Mill Rd \n\n Joliet, IL 60431 ",
        phone: " 815-555-0100 ",
      }),
    ).toEqual({
      address: "12 Mill Rd, Joliet, IL 60431",
      full: "12 Mill Rd, Joliet, IL 60431 - Tel. 815-555-0100",
    });
    expect(contactLine({ phone: "815-555-0100" })).toEqual({
      address: "",
      full: "Tel. 815-555-0100",
    });
    expect(contactLine({ mailingAddress: null, phone: null })).toEqual({ address: "", full: "" });
    expect(contactLine({})).toEqual({ address: "", full: "" });
  });
});

describe("the G702 summary's From (contractor) block", () => {
  it("prints the saved address and phone under the company's name", () => {
    const ops = g702({ mailingAddress: "12 Mill Rd\nJoliet, IL 60431", phone: "815-555-0100" });
    const line = "12 Mill Rd, Joliet, IL 60431 - Tel. 815-555-0100";
    expect(ops).toContain(shown(line));
    // Below the name (PDF y grows upward), above the next row's "Owner" label.
    const label = baseline(ops, "From (contractor)");
    const at = baseline(ops, line);
    expect(at).toBeLessThan(label);
    expect(at).toBeGreaterThan(baseline(ops, "Owner"));
  });

  it("drops the phone, never the address, when both do not fit the column", () => {
    const address = "Suite 400, 1200 West Industrial Park Boulevard, Bolingbrook, IL 60440";
    const ops = g702({ mailingAddress: address, phone: "630-555-0199" });
    expect(ops).not.toContain("Tel. 630-555-0199");
    expect(ops).toMatch(/\(Suite 400, 1200 West[^)]*\) Tj/);
    expect(textWidth(address, 7)).toBeGreaterThan(170);
  });

  it("prints nothing extra when the company saved no address or phone", () => {
    const before = g702({});
    expect(g702({ mailingAddress: null, phone: null })).toBe(before);
    expect(before).not.toContain("Tel. ");
  });
});
