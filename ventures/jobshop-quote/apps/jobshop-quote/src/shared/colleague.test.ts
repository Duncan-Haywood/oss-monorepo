import { describe, expect, it } from "vitest";
import { isColleague, isCompanyDomain, mailDomain } from "./colleague";

describe("isColleague", () => {
  it("is another verified address at the RFQ sender's company domain", () => {
    expect(isColleague("dana@acme-robotics.test", "sam@acme-robotics.test")).toBe(true);
    expect(isColleague("Dana@ACME-robotics.test", " sam@acme-robotics.test ")).toBe(true);
  });

  it("is not the same address, another domain, a subdomain or an unverified sender", () => {
    expect(isColleague("dana@acme-robotics.test", "dana@acme-robotics.test")).toBe(false);
    expect(isColleague("dana@acme-robotics.test", "sam@acme-robotics.test.evil.test")).toBe(false);
    expect(isColleague("dana@acme-robotics.test", "sam@mail.acme-robotics.test")).toBe(false);
    expect(isColleague("dana@acme-robotics.test", "sam@other.test")).toBe(false);
    expect(isColleague("dana@acme-robotics.test", null)).toBe(false);
    expect(isColleague(null, "sam@acme-robotics.test")).toBe(false);
  });

  it("never pairs two people at a free mailbox provider", () => {
    expect(isColleague("dana@gmail.com", "sam@gmail.com")).toBe(false);
    expect(isColleague("dana@outlook.com", "sam@outlook.com")).toBe(false);
    expect(isCompanyDomain("gmail.com")).toBe(false);
    expect(isColleague("dana@btinternet.com", "sam@btinternet.com")).toBe(false);
    expect(isColleague("dana@t-online.de", "sam@t-online.de")).toBe(false);
    expect(isCompanyDomain("rogers.com")).toBe(false);
    expect(isCompanyDomain("acme-robotics.test")).toBe(true);
  });

  it("reads a domain only from a well-formed address", () => {
    expect(mailDomain("a@B.Test")).toBe("b.test");
    expect(mailDomain("@b.test")).toBeNull();
    expect(mailDomain("a@localhost")).toBeNull();
    expect(mailDomain("a@b..test")).toBeNull();
  });
});
