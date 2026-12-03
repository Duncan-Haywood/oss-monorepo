// The shop's follow-up template (shared/follow-up-template.ts): placeholders filled from the quote,
// typos refused on save, and an edited follow-up turned back into a template.
import { describe, expect, it } from "vitest";
import {
  cleanFollowUpTemplate,
  type FollowUpTemplateFacts,
  followUpTemplateError,
  pickFollowUpTemplate,
  renderFollowUpTemplate,
  templateFieldFor,
  toFollowUpTemplate,
} from "./follow-up-template";

const facts: FollowUpTemplateFacts = {
  customerName: "Sam Lee",
  quoteLabel: "Q-1001 Rev 2",
  sentDay: "2026-11-20",
  senderName: "Dana Estimator",
  shopName: "Acme Machine",
};

describe("renderFollowUpTemplate", () => {
  it("fills every placeholder from the quote", () => {
    expect(
      renderFollowUpTemplate(
        "Hi {contact},\n\n{quote} went out {sent}. Questions?\n\n{sender}\n{shop}",
        facts,
      ),
    ).toBe(
      "Hi Sam Lee,\n\nQ-1001 Rev 2 went out 2026-11-20. Questions?\n\nDana Estimator\nAcme Machine",
    );
  });

  it("forgives case and spaces inside the braces", () => {
    expect(renderFollowUpTemplate("{ Quote } for { CONTACT }", facts)).toBe(
      "Q-1001 Rev 2 for Sam Lee",
    );
  });

  it("falls back to words that read when a fact is missing", () => {
    const m = renderFollowUpTemplate("Hello {contact}, our quote {quote} sent {sent}.", {
      ...facts,
      customerName: "  ",
      sentDay: null,
    });
    expect(m).toBe("Hello there, our quote Q-1001 Rev 2 sent recently.");
  });

  it("leaves text in braces that is not a placeholder as written", () => {
    expect(renderFollowUpTemplate("Part {A} on {quote}", facts)).toBe("Part {A} on Q-1001 Rev 2");
  });

  it("puts a multi-line contact on one line", () => {
    expect(renderFollowUpTemplate("Hello {contact},", { ...facts, customerName: "Sam\nLee" })).toBe(
      "Hello Sam Lee,",
    );
  });
});

describe("followUpTemplateError", () => {
  it("accepts the known placeholders and plain text", () => {
    expect(followUpTemplateError("Hello {contact}, {quote} {sent} {sender} {shop}")).toBeNull();
    expect(followUpTemplateError("No placeholders at all.")).toBeNull();
  });

  it("names a typo and lists what is allowed", () => {
    const e = followUpTemplateError("Hello {contct}, about {quote}");
    expect(e).toContain("{contct}");
    expect(e).toContain("{contact}, {quote}, {sent}, {sender}, {shop}");
  });
});

describe("cleanFollowUpTemplate", () => {
  it("normalises line endings and trims blank edges, keeping inner blank lines", () => {
    expect(cleanFollowUpTemplate("\r\nHi {contact},  \r\n\r\nThanks\r\n\r\n")).toBe(
      "Hi {contact},\n\nThanks",
    );
  });

  it("is null for nothing", () => {
    expect(cleanFollowUpTemplate("  \n ")).toBeNull();
    expect(cleanFollowUpTemplate(null)).toBeNull();
  });
});

describe("toFollowUpTemplate", () => {
  it("puts the quote's facts back as placeholders", () => {
    const edited =
      "Hi Sam Lee,\n\nAny update on Q-1001 Rev 2 from 2026-11-20? We can hold the material price.\n\nDana Estimator\nAcme Machine";
    const t = toFollowUpTemplate(edited, facts);
    expect(t).toBe(
      "Hi {contact},\n\nAny update on {quote} from {sent}? We can hold the material price.\n\n{sender}\n{shop}",
    );
    expect(followUpTemplateError(t)).toBeNull();
  });

  it("round-trips: the saved template renders back to the same message", () => {
    const edited = "Hello Sam Lee, checking on Q-1001 Rev 2.\nDana Estimator";
    expect(renderFollowUpTemplate(toFollowUpTemplate(edited, facts), facts)).toBe(edited);
  });

  it("takes the longest fact whole and does not match inside words", () => {
    const t = toFollowUpTemplate("Re Q-1001 Rev 2 and Q-1001 Rev 20, Sam Leeds", facts);
    expect(t).toBe("Re {quote} and Q-1001 Rev 20, Sam Leeds");
  });

  it("leaves a fact shorter than three characters as typed", () => {
    expect(toFollowUpTemplate("Hi Al, see Q-1001 Rev 2", { ...facts, customerName: "Al" })).toBe(
      "Hi Al, see {quote}",
    );
  });

  it("works on a draft rendered from the built-in fallbacks too", () => {
    const t = toFollowUpTemplate("Hello there, about Q-1001 Rev 2.", {
      ...facts,
      customerName: null,
    });
    expect(t).toBe("Hello there, about {quote}.");
  });
});

describe("pickFollowUpTemplate", () => {
  it("uses the later template only once a follow-up has gone", () => {
    expect(pickFollowUpTemplate("First {quote}", "Again {quote}", 0)).toEqual({
      template: "First {quote}",
      kind: "first",
    });
    expect(pickFollowUpTemplate("First {quote}", "Again {quote}", 1)).toEqual({
      template: "Again {quote}",
      kind: "later",
    });
    expect(pickFollowUpTemplate("First", "Again", 4)?.kind).toBe("later");
  });

  it("falls back to the first template, then to the draft", () => {
    expect(pickFollowUpTemplate("First", null, 2)).toEqual({ template: "First", kind: "first" });
    expect(pickFollowUpTemplate("First", "  \n ", 2)?.kind).toBe("first");
    // A later template alone leaves the first follow-up on the built-in draft.
    expect(pickFollowUpTemplate(null, "Again", 0)).toBeNull();
    expect(pickFollowUpTemplate(null, "Again", 1)).toEqual({ template: "Again", kind: "later" });
    expect(pickFollowUpTemplate(null, null, 3)).toBeNull();
  });

  it("names the field a form's save writes", () => {
    expect(templateFieldFor(0)).toBe("followUpTemplate");
    expect(templateFieldFor(1)).toBe("followUpTemplateLater");
  });
});
