// E2E: an RFQ emailed to the shop's address, read and confirmed, then the buyer's reply in the same
// thread ("make that 200") lands on that RFQ, not a new one, and the RFQ says what is new since the
// read and which confirmed part a re-read would keep as it is (shared/since-read.ts). The mail goes
// through the worker's real `email` handler (helpers.ts deliverEmail); the company and people are
// invented. A reply from someone else that cites the same Message-ID becomes an RFQ of its own.
import { expect, test } from "@playwright/test";
import { card, deliverEmail, RFQ_EMAIL, rawEmail, signUpWithShop } from "./helpers";

const BUYER = "dana.ortiz@example-robotics.test";
const FIRST_ID = "<rfq-brackets-1@example-robotics.test>";

test("a reply in an emailed RFQ's thread shows as new since the last read", async ({
  page,
  request,
}) => {
  const { orgPath } = await signUpWithShop(page, { tag: "reply", shop: "E2E Reply Shop" });

  // The shop turns on its RFQ address.
  await page.goto(`${orgPath}/rfqs`);
  const byEmail = card(page, "RFQs by email");
  await byEmail.getByRole("button", { name: "Turn on RFQ email" }).click();
  const address = (await byEmail.locator("code").textContent())?.trim() ?? "";
  expect(address).toMatch(/^rfq\+[^@]+@rfq\.e2e\.test$/);

  // Mail to an address the shop never had is refused with the SMTP text the sender sees.
  const wrong = "rfq+not-a-shop@rfq.e2e.test";
  expect(
    await deliverEmail(request, {
      from: BUYER,
      to: wrong,
      raw: rawEmail({
        from: BUYER,
        to: wrong,
        subject: "RFQ",
        messageId: "<wrong-0@example-robotics.test>",
        text: "Please quote 10 pcs of BRK-1001.",
      }),
    }),
  ).toBe("No such RFQ address");

  const first = await deliverEmail(request, {
    from: BUYER,
    to: address,
    raw: rawEmail({
      from: `Dana Ortiz <${BUYER}>`,
      to: address,
      subject: "RFQ - brackets and spacers",
      messageId: FIRST_ID,
      // The fixture's own header lines are the paste's; the body starts after them.
      text: RFQ_EMAIL.split("\n").slice(3).join("\n"),
    }),
  });
  expect(first).toBeNull();

  await page.reload();
  await expect(page.getByRole("link", { name: "RFQ - brackets and spacers" })).toHaveCount(1);
  await page.getByRole("link", { name: "RFQ - brackets and spacers" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  const rfqUrl = page.url();

  // Read it, then confirm the bracket at the quantities the first email asked for.
  await page.getByRole("button", { name: /^Extract/ }).click();
  const bracket = card(page, /^BRK-1001/);
  await expect(bracket).toBeVisible();
  await bracket.getByRole("button", { name: "Confirm" }).click();
  await expect(bracket.getByText("confirmed", { exact: true })).toBeVisible();
  await expect(page.getByTestId("since-read")).toHaveCount(0);

  // The buyer replies in the thread, quoting the first email under their new line.
  const reply = await deliverEmail(request, {
    from: BUYER,
    to: address,
    raw: rawEmail({
      from: `Dana Ortiz <${BUYER}>`,
      to: address,
      subject: "Re: RFQ - brackets and spacers",
      messageId: "<rfq-brackets-2@example-robotics.test>",
      inReplyTo: FIRST_ID,
      text: [
        "Sorry, one change: make that 200 pcs of BRK-1001, not 100.",
        "",
        "On Mon, Nov 30, 2026 at 9:00 AM Dana Ortiz wrote:",
        "> Hi, please quote the parts below.",
        "> Part number: BRK-1001 Rev B",
      ].join("\n"),
    }),
  });
  expect(reply).toBeNull();

  await page.goto(rfqUrl);
  const since = page.getByTestId("since-read");
  await expect(since).toBeVisible();
  await expect(since.locator("pre")).toContainText("make that 200 pcs of BRK-1001");
  // Only the new line: the quoted first email is not repeated as new.
  await expect(since.locator("pre")).not.toContainText("Hi, please quote the parts below.");
  await expect(since.locator("strong")).toHaveText("BRK-1001");
  await expect(since).toContainText("check quantities, revision, material and finish there");

  // Still one RFQ in the inbox: the reply went onto it.
  await page.goto(`${orgPath}/rfqs`);
  await expect(page.getByRole("link", { name: /brackets and spacers/ })).toHaveCount(1);

  // Someone else citing the same Message-ID does not add to Dana's RFQ: it becomes its own.
  const stranger = await deliverEmail(request, {
    from: "someone@example-other.test",
    to: address,
    raw: rawEmail({
      from: `Someone <someone@example-other.test>`,
      to: address,
      subject: "Re: RFQ - brackets and spacers (forwarded)",
      messageId: "<fwd-3@example-other.test>",
      inReplyTo: FIRST_ID,
      text: "Please also quote 500 pcs of BRK-1001.",
    }),
  });
  expect(stranger).toBeNull();
  await page.reload();
  await expect(page.getByRole("link", { name: /brackets and spacers/ })).toHaveCount(2);
  await page.goto(rfqUrl);
  await expect(page.getByTestId("since-read").locator("pre")).not.toContainText("500 pcs");
});
