// Ported from apps/payapps/src/worker/lib/unsubscribe-token.test.ts, plus the cases a red-team
// campaign (2026-11-30) found nothing guarding: the 32-character secret floor and a link with an
// empty organization or member id.
import { expect, it } from "vitest";
import { signUnsubscribe, unsubscribeSecret, verifyUnsubscribe } from "./unsubscribe-token";

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const SECRET = "s".repeat(40);

it("verifies its own token and refuses every other spelling of the same bytes", async () => {
  const t = await signUnsubscribe(SECRET, "org_1", "usr_1");
  expect(await verifyUnsubscribe(SECRET, "org_1", "usr_1", t)).toBe(true);
  // The last of 43 characters carries 4 bits and 2 spare ones: the three siblings that differ only
  // in the spare bits decode to the same signature and must still be refused.
  const last = B64.indexOf(t.at(-1) ?? "");
  for (let spare = 1; spare < 4; spare++) {
    const sibling = `${t.slice(0, -1)}${B64[(last & ~3) | spare]}`;
    expect(await verifyUnsubscribe(SECRET, "org_1", "usr_1", sibling)).toBe(false);
  }
});

it("takes a secret of 32 characters or more, and no shorter one", () => {
  expect(unsubscribeSecret({ AUTH_SECRET: "a".repeat(32) })).toBe("a".repeat(32));
  expect(unsubscribeSecret({ AUTH_SECRET: "a".repeat(31) })).toBeNull();
  expect(unsubscribeSecret({ AUTH_SECRET: "" })).toBeNull();
  expect(unsubscribeSecret({})).toBeNull();
});

it("refuses a link with an empty organization or member id, even one signed for it", async () => {
  // Each id alone: a check that needed both to be empty would let these through.
  const noOrg = await signUnsubscribe(SECRET, "", "usr_1");
  expect(await verifyUnsubscribe(SECRET, "", "usr_1", noOrg)).toBe(false);
  const noUser = await signUnsubscribe(SECRET, "org_1", "");
  expect(await verifyUnsubscribe(SECRET, "org_1", "", noUser)).toBe(false);
});
