import { signupSourceFromSearch } from "@shared/signup-source";
import { describe, expect, it } from "vitest";
import { signupEntryUrl } from "./signup-entry";

describe("signupEntryUrl", () => {
  it("sends /signup, /sign-up/ and /?signup to the sign-up page", () => {
    for (const p of ["/signup", "/signup/", "/SignUp", "/sign-up/"])
      expect(signupEntryUrl(p, "")).toBe("/sign-up");
    expect(signupEntryUrl("/", "?signup")).toBe("/sign-up");
    expect(signupEntryUrl("/", "?signup=1")).toBe("/sign-up");
  });

  it("keeps the page that sent the visit", () => {
    const to = signupEntryUrl("/signup", "?from=jobshop-site/pricing", "#x");
    expect(to).toBe("/sign-up?from=jobshop-site%2Fpricing#x");
    expect(signupSourceFromSearch(new URL(to ?? "", "https://x.invalid").search)).toBe(
      "jobshop-site/pricing",
    );
    expect(signupEntryUrl("/", "?signup&from=products")).toBe("/sign-up?from=products");
  });

  it("leaves the real sign-up page, ?signup=0 and every other path alone", () => {
    expect(signupEntryUrl("/sign-up", "?from=x")).toBeNull();
    expect(signupEntryUrl("/", "?signup=0")).toBeNull();
    expect(signupEntryUrl("/", "?signup=false")).toBeNull();
    expect(signupEntryUrl("/", "")).toBeNull();
    for (const p of ["/sign-in", "/rfqs", "/app/1/signup"])
      expect(signupEntryUrl(p, "?signup")).toBeNull();
  });
});
