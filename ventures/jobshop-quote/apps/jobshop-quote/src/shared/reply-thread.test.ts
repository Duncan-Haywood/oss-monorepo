import { describe, expect, it } from "vitest";
import { domainOf, newReplyText, parentMessageIds, sameSender } from "./reply-thread";

describe("reply threading", () => {
  it("lists the direct parent first, then References from newest to the root", () => {
    expect(parentMessageIds("<root@x.test> <mid@x.test> <p@x.test>", "<p@x.test>")).toEqual([
      "<p@x.test>",
      "<mid@x.test>",
      "<root@x.test>",
    ]);
    expect(parentMessageIds(null, "<p@x.test>")).toEqual(["<p@x.test>"]);
    expect(parentMessageIds("junk", null)).toEqual([]);
  });

  it("counts a sender at the first sender's domain, and nobody when it is unknown", () => {
    expect(domainOf(" Dana@Example-Robotics.test ")).toBe("example-robotics.test");
    expect(domainOf("no-at-sign")).toBeNull();
    expect(sameSender("dana@acme.test", [null, "sam@ACME.test"])).toBe(true);
    expect(sameSender("dana@acme.test", ["dana@acme.test.evil.test"])).toBe(false);
    expect(sameSender(null, ["dana@acme.test"])).toBe(false);
  });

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
    // A "From:" line that is not a quoted header block is the buyer's own text.
    expect(newReplyText("From: our Ohio plant\nShip to Dayton.")).toBe(
      "From: our Ohio plant\nShip to Dayton.",
    );
    expect(newReplyText("> only quoted\n> lines")).toBe("");
  });
});
