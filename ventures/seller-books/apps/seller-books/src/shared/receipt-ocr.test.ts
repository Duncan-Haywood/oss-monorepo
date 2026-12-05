// A receipt photo read end to end: the same Tesseract build and English model the app serves under /ocr/
// (tesseract.js, in Node here), with the app's receipt settings, then readReceipt. The photo is made up
// (scripts/make-receipt-fixture.mjs draws it: a till receipt turned 2 degrees on a grey table).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { RECEIPT_PARAMS } from "@client/lib/ocr";
import { describe, expect, it } from "vitest";
import { readReceipt } from "./receipt-read";

const require = createRequire(import.meta.url);
const langPath = `${dirname(require.resolve("@tesseract.js-data/eng/package.json"))}/4.0.0_best_int`;

describe("a receipt photo read by Tesseract", () => {
  it("fills the total, the date and the store", { timeout: 120_000 }, async () => {
    const { createWorker, OEM } = await import("tesseract.js");
    const w = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath,
      cacheMethod: "none",
      gzip: true,
    });
    try {
      await w.setParameters(RECEIPT_PARAMS as unknown as Parameters<typeof w.setParameters>[0]);
      const photo = readFileSync(
        new URL("../../test/fixtures/receipt-photo-thrift.jpg", import.meta.url),
      );
      const text = (await w.recognize(photo)).data.text;
      const r = readReceipt(text, "2026-11-29");
      expect(r.total?.value, text).toBe(2141);
      expect(r.total?.basis, text).toBe("total");
      expect(r.date?.value, text).toBe("2026-11-28");
      expect(r.store?.value, text).toBe("HILLTOP THRIFT SHOP");
    } finally {
      await w.terminate();
    }
  });
});
