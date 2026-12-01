// warmReceiptReader (perf, 2026-12-01): opening the photo picker starts the OCR engine's download, and the
// read that follows uses that same engine instead of loading a second one. A failed warm-up is not cached:
// the read loads again and reports its own error. tesseract.js is faked here (receipt-ocr.test.ts runs the
// real one); the suite shares one module registry (isolate: false), so the fake is undone afterwards.
import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const createWorker = vi.fn();

async function freshOcr() {
  vi.resetModules();
  vi.doMock("tesseract.js", () => ({ createWorker, OEM: { LSTM_ONLY: 1 } }));
  return import("./ocr");
}

function fakeWorker(text: string) {
  return {
    setParameters: vi.fn(async () => {}),
    recognize: vi.fn(async () => ({ data: { text } })),
  };
}

beforeEach(() => {
  createWorker.mockReset();
  vi.stubGlobal("window", { location: { origin: "https://app.example" } });
});

afterAll(() => {
  vi.doUnmock("tesseract.js");
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe("warmReceiptReader", () => {
  it("starts the engine once; the read reuses it", async () => {
    const w = fakeWorker("TOTAL 21.41");
    createWorker.mockResolvedValue(w);
    const ocr = await freshOcr();
    ocr.warmReceiptReader();
    ocr.warmReceiptReader(); // the picker opened twice
    await vi.waitFor(() => expect(createWorker).toHaveBeenCalledTimes(1));
    expect(await ocr.receiptText(new Blob(["x"]))).toBe("TOTAL 21.41");
    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(w.setParameters).toHaveBeenCalledWith(ocr.RECEIPT_PARAMS);
    expect(createWorker.mock.calls[0]?.[2]).toMatchObject({
      workerPath: "https://app.example/ocr/worker.min.js",
      langPath: "https://app.example/ocr/lang",
    });
  });

  it("a failed warm-up is not kept: the read loads again", async () => {
    createWorker.mockRejectedValueOnce(new Error("offline"));
    createWorker.mockResolvedValueOnce(fakeWorker("TOTAL 5.00"));
    const ocr = await freshOcr();
    ocr.warmReceiptReader(); // no unhandled rejection: it is dropped
    await vi.waitFor(() => expect(createWorker).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 0));
    expect(await ocr.receiptText(new Blob(["x"]))).toBe("TOTAL 5.00");
    expect(createWorker).toHaveBeenCalledTimes(2);
  });

  it("the photo input warms the engine when the picker opens", () => {
    const src = readFileSync(
      new URL("../components/receipt-photo-reader.tsx", import.meta.url),
      "utf8",
    );
    expect(src).toMatch(/onClick=\{warmReceiptReader\}/);
  });
});
