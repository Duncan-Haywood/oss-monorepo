// The QR encoder against an independent one. qr.fixtures.json holds matrices from the Python
// `qrcode` library (8.x, byte mode, the same version, level and mask), generated 2026-11-30; while
// building, the encoder also matched that library on 18 inputs covering versions 1 to 10 and every
// level, and the zxing-cpp decoder read each back (ROADMAP, "Traveler QR codes").
import { describe, expect, it } from "vitest";
import { encodeQr, qrCapacity, qrPenalty } from "./qr";
import fixtures from "./qr.fixtures.json";

const rows = (m: boolean[][]) => m.map((r) => r.map((d) => (d ? "#" : ".")).join(""));

describe("encodeQr", () => {
  it("matches the reference module for module, version 1 (no alignment pattern)", () => {
    const f = fixtures.hello;
    const q = encodeQr(f.text, "L", f.mask);
    expect(q.version).toBe(1);
    expect(rows(q.modules)).toEqual(f.rows);
  });

  it("matches the reference for a traveler-length link: version 8, with version bits", () => {
    const f = fixtures.url;
    const q = encodeQr(f.text, "M", f.mask);
    expect(q.version).toBe(8);
    expect(q.size).toBe(49);
    expect(rows(q.modules)).toEqual(f.rows);
  });

  it("picks the smallest version that holds the text, and the lowest-penalty mask", () => {
    expect(qrCapacity(1, "M")).toBe(14);
    expect(qrCapacity(10, "M")).toBe(213);
    expect(encodeQr("x".repeat(14), "M").version).toBe(1);
    expect(encodeQr("x".repeat(15), "M").version).toBe(2);
    const auto = encodeQr(fixtures.url.text, "M");
    for (let m = 0; m < 8; m++) {
      expect(qrPenalty(auto.modules)).toBeLessThanOrEqual(
        qrPenalty(encodeQr(fixtures.url.text, "M", m).modules),
      );
    }
  });

  it("refuses text longer than version 10 holds", () => {
    expect(() => encodeQr("x".repeat(214), "M")).toThrow(/Too long for a QR code: 214 bytes/);
  });
});
