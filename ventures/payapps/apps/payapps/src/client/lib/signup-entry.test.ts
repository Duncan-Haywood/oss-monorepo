import { signupSourceFromSearch } from "@shared/signup-source";
import { describe, expect, it } from "vitest";
import { initialAuthMode } from "./auth-mode";
import { signupEntryUrl } from "./signup-entry";

describe("signupEntryUrl", () => {
  it("sends /signup and /sign-up to the home page's sign-up form", () => {
    for (const p of ["/signup", "/sign-up", "/signup/", "/Sign-Up"])
      expect(signupEntryUrl(p, "")).toBe("/?signup");
  });

  it("keeps the page that sent the visit, so the sign-up is still counted to it", () => {
    const to = signupEntryUrl("/signup", "?from=payapps-site/pricing");
    expect(to).toBe("/?signup&from=payapps-site%2Fpricing");
    const search = (to ?? "").slice(1);
    expect(initialAuthMode(search)).toBe("sign-up");
    expect(signupSourceFromSearch(search)).toBe("payapps-site/pricing");
  });

  it("does not repeat a signup parameter already there, and keeps the hash", () => {
    expect(signupEntryUrl("/sign-up", "?signup=1&from=x", "#top")).toBe("/?signup&from=x#top");
  });

  it("leaves every other path alone", () => {
    for (const p of ["/", "/sign-in", "/signups", "/orgs/1/signup", "/legal/terms"])
      expect(signupEntryUrl(p, "?signup")).toBeNull();
  });
});
