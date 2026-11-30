import { describe, expect, it } from "vitest";
import { openJson, sealJson, sha256Hex, TokenBoxError } from "./token-box";

const KEY = "k".repeat(40);

describe("token box", () => {
  it("round-trips, with a fresh IV each time and no plaintext in the output", async () => {
    const tokens = { accessToken: "secret-access", refreshToken: "secret-refresh" };
    const a = await sealJson(KEY, "qbo-tokens-v1", "org_a", tokens);
    const b = await sealJson(KEY, "qbo-tokens-v1", "org_a", tokens);
    expect(a).not.toBe(b);
    expect(a).not.toContain("secret");
    expect(await openJson(KEY, "qbo-tokens-v1", "org_a", a)).toEqual(tokens);
  });

  it("refuses another org, another purpose, another key and a tampered value", async () => {
    const sealed = await sealJson(KEY, "qbo-tokens-v1", "org_a", { x: 1 });
    await expect(openJson(KEY, "qbo-tokens-v1", "org_b", sealed)).rejects.toThrow(TokenBoxError);
    await expect(openJson(KEY, "other", "org_a", sealed)).rejects.toThrow(TokenBoxError);
    await expect(openJson("j".repeat(40), "qbo-tokens-v1", "org_a", sealed)).rejects.toThrow(
      TokenBoxError,
    );
    const [v, iv, ct] = sealed.split(".");
    const flipped = `${v}.${iv}.${ct?.startsWith("A") ? `B${ct.slice(1)}` : `A${ct?.slice(1)}`}`;
    await expect(openJson(KEY, "qbo-tokens-v1", "org_a", flipped)).rejects.toThrow(TokenBoxError);
    await expect(openJson(KEY, "qbo-tokens-v1", "org_a", "plain")).rejects.toThrow(TokenBoxError);
  });

  it("refuses a short key and accepts one of exactly 32 characters", async () => {
    await expect(sealJson("short", "p", "o", {})).rejects.toThrow(/32 characters/);
    await expect(sealJson("k".repeat(31), "p", "o", {})).rejects.toThrow(/32 characters/);
    const k32 = "k".repeat(32);
    expect(await openJson(k32, "p", "o", await sealJson(k32, "p", "o", { ok: 1 }))).toEqual({
      ok: 1,
    });
  });

  it("writes the documented format: v1, a 96-bit IV, ciphertext plus a 16-byte tag", async () => {
    const sealed = await sealJson(KEY, "p", "o", "x");
    const parts = sealed.split(".");
    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe("v1");
    expect(parts[1]).toMatch(/^[A-Za-z0-9_-]{16}$/); // 12 bytes, unpadded base64url
    // JSON '"x"' is 3 bytes, plus the 16-byte GCM tag: 19 bytes, 26 characters unpadded.
    expect(parts[2]).toMatch(/^[A-Za-z0-9_-]{26}$/);
  });

  it("refuses a sealed value with extra segments or a wrong-length IV", async () => {
    const sealed = await sealJson(KEY, "p", "o", { x: 1 });
    await expect(openJson(KEY, "p", "o", `${sealed}.junk`)).rejects.toThrow(TokenBoxError);
    const [v, iv, ct] = sealed.split(".");
    await expect(openJson(KEY, "p", "o", `${v}.${iv}AAAA.${ct}`)).rejects.toThrow(TokenBoxError);
    await expect(openJson(KEY, "p", "o", `${v}.${iv}.${ct}=`)).rejects.toThrow(TokenBoxError);
  });

  it("hashes with SHA-256", async () => {
    expect(await sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});
