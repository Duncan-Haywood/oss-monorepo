// The stills' "today": a few days after application #2's period ends (Oct 31), so every date the
// stills show (the cash report's "held N days", a waiver's "Sent" date and its form date, the payment
// form's default) is the same on every capture. The e2e server's clock starts here (FAKE_NOW, set by
// playwright.stills.config.ts) and so does the browser's (page.clock in capture.stills.ts).
export const STILLS_NOW = "2026-11-04T16:00:00.000Z";
export const STILLS_TODAY = STILLS_NOW.slice(0, 10);
