// The page a job traveler's QR code opens, on a phone: signed out it goes to sign in and comes back,
// one tap records the part done through that operation, and the quote's Job card then shows it.
// The code itself is checked in src/shared/qr.test.ts and test/worker/traveler.test.ts; this spec
// opens the link the code holds (the worker's opDoneUrl) the way a phone camera would.
import { devices, expect, test } from "@playwright/test";
import { api, card, field, signUpWithShop } from "./helpers";

test.use({ ...devices["iPhone 13"], defaultBrowserType: "chromium" });

test("a traveler code marks the operation done from a phone, through sign-in", async ({
  page,
  baseURL,
  browser,
}) => {
  const base = baseURL as string;
  const { orgId, email } = await signUpWithShop(page, { tag: "opqr", shop: "E2E Traveler Shop" });
  const o = `/api/orgs/${orgId}`;
  const mill = await api<{ id: string }>(page.request, base, "POST", `${o}/rate-card/machines`, {
    name: "Haas VF-2",
    kind: "mill_3axis",
    hourlyRateCents: 9_500,
  });
  const lathe = await api<{ id: string }>(page.request, base, "POST", `${o}/rate-card/machines`, {
    name: "Okuma LB3000",
    kind: "lathe",
    hourlyRateCents: 8_500,
  });
  const q = await api<{ id: string }>(page.request, base, "POST", `${o}/quotes`, {
    customerCompany: "Example Robotics",
  });
  const op = (machineId: string, label: string) => ({
    machineId,
    label,
    setupMinutes: 30,
    cycleMinutesPerPart: 2,
  });
  await api(page.request, base, "POST", `${o}/quotes/${q.id}/lines`, {
    partNumber: "BRK-1001",
    inputs: {
      quantities: [25],
      customerSuppliedMaterial: true,
      material: null,
      operations: [op(mill.id, "Profile"), op(mill.id, "Flip, pockets"), op(lathe.id, "Bore")],
    },
  });
  await api(page.request, base, "POST", `${o}/quotes/${q.id}/send`);
  const won = await api<{ lines: { id: string }[] }>(
    page.request,
    base,
    "POST",
    `${o}/quotes/${q.id}/outcome`,
    { outcome: "won", poNumber: "PO-7781" },
  );
  const lineId = won.lines?.[0]?.id ?? "";
  expect(lineId).not.toBe("");
  const opPath = `/app/${orgId}/quotes/${q.id}/op/${lineId}/2`;

  // A phone that is not signed in: sign in, then land on the operation's page.
  const phone = await browser.newContext({ ...devices["iPhone 13"], baseURL: base });
  const p = await phone.newPage();
  await p.goto(opPath);
  await p.waitForURL(/\/sign-in\?next=/);
  await field(p, "Email").fill(email);
  await field(p, "Password").fill("e2e-password-only");
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL((u) => u.pathname === opPath);

  const c = card(p, "Operation done");
  await expect(c.getByText("BRK-1001: Op 20 (Flip, pockets)")).toBeVisible();
  await expect(c.getByText("No operation recorded done yet.")).toBeVisible();
  await c.getByRole("button", { name: "Mark done through Op 20" }).click();
  await expect(c.getByText("Saved. Shop load plans only what is left.")).toBeVisible();
  await expect(c.getByText("Recorded done through Op 20.")).toBeVisible();
  await expect(c.getByRole("button", { name: "Undo: back to through Op 10" })).toBeVisible();
  // The clock on the same operation: start, see it running, stop (op-time-clock).
  await c.getByRole("button", { name: "Start the clock on Op 20" }).click();
  await expect(c.getByText(/Your clock is running since/)).toBeVisible();
  await expect(c.getByText(/1 clock running/)).toBeVisible();
  await c.getByRole("button", { name: "Stop the clock on Op 20" }).click();
  await expect(c.getByRole("button", { name: "Start the clock on Op 20" })).toBeVisible();
  if (process.env.OP_QR_SHOT) await p.screenshot({ path: process.env.OP_QR_SHOT, fullPage: true });

  // The office sees it on the quote's Job card, and shop load counts the rest only.
  await page.goto(`/app/${orgId}/quotes/${q.id}`);
  const job = card(page, "Job");
  await expect(job.getByRole("combobox", { name: "BRK-1001: operations done" })).toHaveValue("2");
  // The clocked stretch shows on the quote's "Time on the floor" card beside the quoted time.
  const floor = card(page, "Time on the floor");
  await expect(floor.getByText("Clocked stretches (1)")).toBeVisible();
  const load = await api<{ jobs: { opsDone: number; opsTotal: number }[] }>(
    page.request,
    base,
    "GET",
    `${o}/shop-load`,
  );
  expect(load.jobs[0]).toMatchObject({ opsDone: 2, opsTotal: 3 });

  // A code for an operation the part does not have says to reprint.
  await p.goto(`/app/${orgId}/quotes/${q.id}/op/${lineId}/4`);
  await expect(
    p.getByText(/does not have \(3 operations\)\. Reprint the traveler\./),
  ).toBeVisible();
  await phone.close();
});
