import { describe, expect, it } from "vitest";
import { type GettingStartedInput, gettingStarted } from "./getting-started";
import { nextStepEmail, oneLine, startEmail, stopLinkLine } from "./onboarding-email";

const input = (over: Partial<GettingStartedInput> = {}): GettingStartedInput => ({
  level: 1,
  profile: { legalName: "Acme", systemName: "", systemDescription: "" },
  assessed: 0,
  total: 15,
  evidenceFiles: 0,
  assets: 0,
  teammates: 0,
  maxMembers: 1,
  affirmed: false,
  ...over,
});

const opts = (i: GettingStartedInput, orgName = "Acme Machining") => ({
  appUrl: "https://cmmc.example.test/",
  orgName,
  daysSinceCreated: 4.6,
  assessed: i.assessed,
  requirements: i.total,
});

describe("startEmail", () => {
  it("says nothing is assessed, gives both ways in and the profile step when it is open", () => {
    const i = input();
    const mail = startEmail(gettingStarted(i), opts(i));
    expect(mail?.subject).toBe("Start the Level 1 self-assessment (Acme Machining)");
    expect(mail?.text).toContain("in CMMC Workspace 4 days ago");
    expect(mail?.text).toContain('"Import spreadsheet" on the Controls tab');
    expect(mail?.text).toContain("Controls: https://cmmc.example.test/?tab=controls");
    expect(mail?.text).toContain("Also open: Describe your company");
    expect(mail?.text).toContain("https://cmmc.example.test/?tab=settings");
    expect(mail?.text).toContain("It is not a certification");
    expect(mail?.text).toContain("We send at most one more");
  });

  it("leaves the profile line out once it is filled, and is null once anything is assessed", () => {
    const filled = input({
      profile: { legalName: "Acme", systemName: "Shop LAN", systemDescription: "CNC and office" },
    });
    expect(startEmail(gettingStarted(filled), opts(filled))?.text).not.toContain("Also open");
    const begun = input({ assessed: 1 });
    expect(startEmail(gettingStarted(begun), opts(begun))).toBeNull();
  });
});

describe("nextStepEmail", () => {
  it("names the unfinished assessment first, and lists what is done", () => {
    const i = input({ assessed: 6, evidenceFiles: 2 });
    const mail = nextStepEmail(gettingStarted(i), opts(i));
    expect(mail?.subject).toBe(
      "Next for Acme Machining in CMMC Workspace: Assess every Level 1 requirement",
    );
    expect(mail?.text).toContain("Done (1 of 4):\n- Attach evidence to a requirement");
    expect(mail?.text).toContain("Next: Assess every Level 1 requirement. 6 of 15 assessed.");
    expect(mail?.text).toContain("This is the last getting-started reminder");
  });

  it("goes to the next open step once the assessment is done", () => {
    const i = input({ assessed: 15 });
    const mail = nextStepEmail(gettingStarted(i), opts(i));
    expect(mail?.text).toContain("Next: Describe your company and the system in scope.");
    expect(mail?.text).toContain("  https://cmmc.example.test/?tab=settings");
  });

  it("is null before anything is assessed and once the checklist is finished", () => {
    const none = input();
    expect(nextStepEmail(gettingStarted(none), opts(none))).toBeNull();
    const all = input({
      profile: { legalName: "Acme", systemName: "LAN", systemDescription: "x" },
      assessed: 15,
      evidenceFiles: 1,
      affirmed: true,
    });
    expect(nextStepEmail(gettingStarted(all), opts(all))).toBeNull();
  });

  it("keeps an organization name to one short line in the subject", () => {
    const i = input({ assessed: 2 });
    const mail = nextStepEmail(gettingStarted(i), opts(i, "Evil\r\nBcc: x@example.test"));
    expect(mail?.subject).not.toMatch(/[\r\n]/);
    expect(mail?.subject).toContain("Evil Bcc: x@example.test");
  });
});

describe("helpers", () => {
  it("oneLine folds whitespace and cuts long text", () => {
    expect(oneLine(" a\n\tb ", 10)).toBe("a b");
    expect(oneLine("x".repeat(20), 5)).toBe("xxxx…");
  });
  it("stopLinkLine names the page", () => {
    expect(stopLinkLine("https://x.test/unsubscribe?o=1")).toContain(
      "https://x.test/unsubscribe?o=1",
    );
  });
});
