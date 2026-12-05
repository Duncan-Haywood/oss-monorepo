import { describe, expect, it } from "vitest";
import { newReplyText } from "./reply-text";

describe("newReplyText", () => {
  it("keeps only what the reply adds above the quoted message", () => {
    expect(
      newReplyText(
        "Model attached.\r\n\r\n\r\nOn Tue, Nov 24, 2026 at 9:02 AM Dana <d@x.test> wrote:\r\n> old",
      ),
    ).toBe("Model attached.");
    expect(newReplyText("Qty 200 too.\n-----Original Message-----\nFrom: Dana")).toBe(
      "Qty 200 too.",
    );
    expect(
      newReplyText("New rev C.\n\nFrom: Dana Ortiz\nSent: Tuesday\nTo: shop\nSubject: RFQ"),
    ).toBe("New rev C.");
    expect(newReplyText("> only quoted\n> lines")).toBe("");
  });

  it("cuts at Gmail's wrapped header, with 'wrote:' on its own line", () => {
    expect(
      newReplyText(
        "Make it 6061-T6.\n\nOn Tue, Nov 24, 2026 at 9:02 AM Dana Ortiz <dana.ortiz@example.test>\nwrote:\n\nRFQ text",
      ),
    ).toBe("Make it 6061-T6.");
  });

  it("keeps the buyer's own lines that only look like headers", () => {
    expect(newReplyText("From: our Ohio plant\nShip to Dayton.")).toBe(
      "From: our Ohio plant\nShip to Dayton.",
    );
    expect(newReplyText("On second thought, 300 pcs.\nThanks")).toBe(
      "On second thought, 300 pcs.\nThanks",
    );
  });
});
