// A module's start button ("Log an RFI", "Start the punch list") opens its empty form and puts the
// cursor in the first field. It once did that a frame later (requestAnimationFrame): on a slow CI
// runner the frame landed after the second field had taken focus, so the second field's text went into
// the first, the required second field stayed empty, the browser refused the submit without a word,
// and 03-phone-width failed both tries (7 of ~90 first attempts, 2026-11-30 to 12-01; backlog P119).
// Here every animation frame queued after the click is held until the second field takes focus, which
// replays that slow runner on any machine.
import { expect, type Page, test } from "@playwright/test";
import { createJob, signUpWithCompany } from "./helpers";

/** Hold animation frames from now on and run them when the second field after this takes focus. */
async function holdFramesUntilSecondFocus(page: Page) {
  await page.evaluate(() => {
    const held: FrameRequestCallback[] = [];
    const real = window.requestAnimationFrame.bind(window);
    let focuses = 0;
    window.requestAnimationFrame = (cb) => {
      held.push(cb);
      return held.length;
    };
    const onFocus = (e: FocusEvent) => {
      // Fields only: the click on the start button is a focus too.
      if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement))
        return;
      focuses += 1;
      if (focuses < 2) return;
      document.removeEventListener("focusin", onFocus, true);
      window.requestAnimationFrame = real;
      // The next task: after Playwright has focused and selected the field, before it types.
      setTimeout(() => {
        for (const cb of held.splice(0)) cb(performance.now());
      }, 0);
    };
    document.addEventListener("focusin", onFocus, true);
  });
}

test("typing into a just-opened form keeps each field's text", async ({ page }) => {
  await signUpWithCompany(page, { tag: "focus", company: "Focus Framing Co" });
  await createJob(page, {
    name: "Elm Street Fourplex",
    number: "F-1",
    gc: "Northline",
    owner: "Elm LLC",
    contractSum: "50,000",
  });

  await holdFramesUntilSecondFocus(page);
  await page.getByRole("button", { name: "Log an RFI" }).click();
  await expect(page.getByLabel("RFI subject")).toBeFocused();
  await page.getByLabel("RFI subject").fill("Ceiling height at corridor 2");
  await page.getByLabel("RFI question").fill("Drawings show 9 ft, the specs 8 ft 6 in. Which?");
  await expect(page.getByLabel("RFI subject")).toHaveValue("Ceiling height at corridor 2");
  await expect(page.getByLabel("RFI question")).toHaveValue(
    "Drawings show 9 ft, the specs 8 ft 6 in. Which?",
  );
  await page.getByRole("button", { name: "Add RFI" }).click();
  await expect(page.locator("#rfis")).toContainText("Ceiling height at corridor 2");

  await holdFramesUntilSecondFocus(page);
  await page.getByRole("button", { name: "Start the punch list" }).click();
  await expect(page.locator("#punch-list form :is(input, textarea, select)").first()).toBeFocused();
  await page.getByLabel("Punch item location").fill("Room 104");
  await page.getByRole("textbox", { name: "Punch item", exact: true }).fill("Missing blocking");
  await expect(page.getByLabel("Punch item location")).toHaveValue("Room 104");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.locator("#punch-list")).toContainText("Missing blocking");
});
