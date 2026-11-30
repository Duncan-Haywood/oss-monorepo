import { describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { dummyPasswordHash, hashPassword, verifyPassword } from "@/lib/auth";

describe("dummyPasswordHash", () => {
  it("is a bcrypt hash at the same cost as real passwords, so a missing account takes as long as a wrong password", async () => {
    const dummy = await dummyPasswordHash();
    const real = await hashPassword("correct horse battery staple");
    expect(dummy).toMatch(/^\$2[aby]\$\d\d\$/);
    expect(bcrypt.getRounds(dummy)).toBe(bcrypt.getRounds(real));
  });

  it("is made once per process and matches no password a caller would send", async () => {
    const [a, b] = await Promise.all([dummyPasswordHash(), dummyPasswordHash()]);
    expect(a).toBe(b);
    for (const guess of ["", "password", "admin", "dummy"]) {
      expect(await verifyPassword(guess, a)).toBe(false);
    }
  });
});
