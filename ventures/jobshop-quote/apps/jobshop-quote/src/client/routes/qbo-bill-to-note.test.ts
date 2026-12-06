// The won quote's QuickBooks card says which address the bill will carry before anyone sends it
// (docs/QUICKBOOKS.md, "Bill to"). Node environment: React's static renderer, no DOM needed.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BillToNote } from "./quickbooks";

const html = (billTo: string[], canPush: boolean) =>
  renderToStaticMarkup(createElement(BillToNote, { billTo, canPush }));

describe("BillToNote", () => {
  it("prints the lines the invoice will carry, one per line, escaped", () => {
    const out = html(["Example Robotics LLC", "12 Mill Road", "<b>Suite</b> 4"], true);
    expect(out).toContain("Example Robotics LLC\n12 Mill Road\n&lt;b&gt;Suite&lt;/b&gt; 4");
    expect(out).toContain("as the invoice will show it");
    // The Online import CSV has no address column, and the card does not pretend otherwise.
    expect(out).toContain("import CSV carries no address");
  });

  it("names the Desktop file when there is no connection to send through", () => {
    expect(html(["12 Mill Road"], false)).toContain("as the QuickBooks Desktop file will show it");
  });

  it("says QuickBooks keeps its own address when none is saved", () => {
    expect(html([], true)).toContain("QuickBooks uses the billing address it already has");
    expect(html([], false)).toContain("the import file leaves the address blank");
  });
});
