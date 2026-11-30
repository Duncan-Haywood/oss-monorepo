import { signupSourceFromSearch } from "@shared/signup-source";
import { describe, expect, it } from "vitest";
import { signupEntryPath } from "./signup-entry";

describe("signupEntryPath", () => {
  it("sends /sign-up, /signup/ and /?signup to the sign-up page", () => {
    for (const p of ["/sign-up", "/sign-up/", "/Sign-Up", "/signup/"])
      expect(signupEntryPath(p, "")).toBe("/signup");
    expect(signupEntryPath("/", "?signup")).toBe("/signup");
    expect(signupEntryPath("/", "?signup=yes")).toBe("/signup");
  });

  it("keeps the page that sent the visit", () => {
    const to = signupEntryPath("/sign-up", "?from=seller-books-site/pricing", "#a");
    expect(to).toBe("/signup?from=seller-books-site%2Fpricing#a");
    expect(signupSourceFromSearch(new URL(to ?? "", "https://x.invalid").search)).toBe(
      "seller-books-site/pricing",
    );
    expect(signupEntryPath("/", "?signup&from=about")).toBe("/signup?from=about");
  });

  it("leaves the real sign-up page, ?signup=0 and every other path alone", () => {
    expect(signupEntryPath("/signup", "?from=x")).toBeNull();
    expect(signupEntryPath("/", "?signup=0")).toBeNull();
    expect(signupEntryPath("/", "?signup=no")).toBeNull();
    expect(signupEntryPath("/", "")).toBeNull();
    for (const p of ["/login", "/orgs/1", "/orgs/1/sign-up"])
      expect(signupEntryPath(p, "?signup")).toBeNull();
  });
});
