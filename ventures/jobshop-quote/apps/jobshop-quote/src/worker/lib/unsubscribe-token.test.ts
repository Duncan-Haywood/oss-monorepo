import { describe, expect, it } from "vitest";
import {
  signUnsubscribe,
  unsubscribeQuery,
  unsubscribeSecret,
  verifyUnsubscribe,
} from "./unsubscribe-token";

const SECRET = "s".repeat(40);

describe("unsubscribe token", () => {
  it("verifies for the same shop and member only", async () => {
    const t = await signUnsubscribe(SECRET, "org_a", "usr_a", "onboarding");
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await verifyUnsubscribe(SECRET, "org_a", "usr_a", t, "onboarding")).toBe(true);
    expect(await verifyUnsubscribe(SECRET, "org_b", "usr_a", t, "onboarding")).toBe(false);
    expect(await verifyUnsubscribe(SECRET, "org_a", "usr_b", t, "onboarding")).toBe(false);
    expect(await verifyUnsubscribe("x".repeat(40), "org_a", "usr_a", t, "onboarding")).toBe(false);
  });

  it("does not let ids shift across the separator", async () => {
    const t = await signUnsubscribe(SECRET, "org_a", "usr_a", "onboarding");
    expect(await verifyUnsubscribe(SECRET, "org_a\nusr", "_a", t, "onboarding")).toBe(false);
  });

  it("refuses malformed, padded, empty and non-canonical tokens", async () => {
    const t = await signUnsubscribe(SECRET, "org_a", "usr_a", "onboarding");
    for (const bad of ["", "abc", `${t}=`, `${t}A`, t.replace(/.$/, "!")]) {
      expect(await verifyUnsubscribe(SECRET, "org_a", "usr_a", bad, "onboarding")).toBe(false);
    }
    // The last character carries two spare bits: a sibling spelling decodes to the same bytes and
    // must still be refused.
    const last = t.at(-1) as string;
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const i = alphabet.indexOf(last);
    const sibling = t.slice(0, -1) + alphabet[(i & ~3) + ((i + 1) & 3)];
    expect(await verifyUnsubscribe(SECRET, "org_a", "usr_a", sibling, "onboarding")).toBe(false);
    expect(await verifyUnsubscribe(SECRET, "", "usr_a", t, "onboarding")).toBe(false);
    // An empty member id is refused even with a token signed for it: one missing id is enough.
    const noUser = await signUnsubscribe(SECRET, "org_a", "", "onboarding");
    expect(await verifyUnsubscribe(SECRET, "org_a", "", noUser, "onboarding")).toBe(false);
    const noOrg = await signUnsubscribe(SECRET, "", "usr_a", "onboarding");
    expect(await verifyUnsubscribe(SECRET, "", "usr_a", noOrg, "onboarding")).toBe(false);
  });

  it("builds the query and needs a secret of 32+ characters", async () => {
    const q = new URLSearchParams(await unsubscribeQuery(SECRET, "org_a", "usr_a", "onboarding"));
    expect(q.get("o")).toBe("org_a");
    expect(q.get("u")).toBe("usr_a");
    expect(await verifyUnsubscribe(SECRET, "org_a", "usr_a", q.get("t") ?? "", "onboarding")).toBe(
      true,
    );
    expect(unsubscribeSecret({})).toBeNull();
    expect(unsubscribeSecret({ AUTH_SECRET: "short" })).toBeNull();
    expect(unsubscribeSecret({ AUTH_SECRET: SECRET })).toBe(SECRET);
  });
});
