// OCR for a receipt photo, in the browser (2026-11-29): Tesseract 5 compiled to WebAssembly (tesseract.js,
// Apache-2.0) with the English LSTM model (tessdata_best, integer, from @tesseract.js-data/eng). The engine,
// its worker and the model are served by this app under <base>/ocr/ (vite.config.ts copies them in at build
// time), so the photo is never uploaded to read it and no third-party CDN is fetched. Loaded only when a
// seller picks a photo to read: about 3.9 MB of engine and 2.9 MB of model (gzipped); the model is kept
// in the browser's IndexedDB after the first read. The same build reads the fixture in receipt-ocr.test.ts.
import { appPath } from "./base-path";

/**
 * Where vite.config.ts puts the engine's files in the built app: a directory named for the tesseract.js and
 * model versions (vite.config.ts, OCR_DIR), so the files under it never change and are cached for a year
 * (public/_headers). Plain "ocr" where Vite's define has not run (unit tests).
 */
export const OCR_PATH: string = import.meta.env.OCR_DIR ?? "ocr";

/** The photo types the engine reads. HEIC is not one: iPhones hand the page a JPEG when asked for an image. */
export const OCR_ACCEPT = "image/jpeg,image/png,image/webp";

/**
 * Tesseract's settings for a till receipt: read the photo as one block of text (page segmentation 6), so a
 * label and the amount at the far end of its row stay on one line. Measured on the test photo (a receipt
 * turned 2 degrees, receipt-ocr.test.ts): automatic segmentation (3) and single-column (4) both found 27 of
 * its 35 words and dropped the whole amount column, TOTAL's amount with it; 6 read all 35, row by row.
 */
export const RECEIPT_PARAMS = {
  tessedit_pageseg_mode: "6",
  preserve_interword_spaces: "1",
} as const;

type TesseractWorker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
let worker: Promise<TesseractWorker> | null = null;

function engine(): Promise<TesseractWorker> {
  worker ??= (async () => {
    const { createWorker, OEM } = await import("tesseract.js");
    const base = new URL(appPath(`/${OCR_PATH}`), window.location.origin).href;
    const w = await createWorker("eng", OEM.LSTM_ONLY, {
      workerPath: `${base}/worker.min.js`,
      corePath: `${base}/core`,
      langPath: `${base}/lang`,
      workerBlobURL: false,
      gzip: true,
    });
    await w.setParameters(RECEIPT_PARAMS as unknown as Parameters<typeof w.setParameters>[0]);
    return w;
  })().catch((e) => {
    worker = null; // a failed load (offline) is tried again on the next photo
    throw e;
  });
  return worker;
}

/**
 * Starts loading the engine and model without reading anything. The photo input calls it when the seller
 * opens the picker, so the download runs while they choose or take the photo instead of after (perf,
 * 2026-12-01: loading is about 2.4 s of a 2.8 s first read at 20 Mbit/s, the read itself 0.4 s). A failed
 * load is dropped here: engine() forgets it, so the read that follows tries again and shows the error.
 */
export function warmReceiptReader(): void {
  engine().catch(() => {});
}

/** The text on a receipt photo, line by line. */
export async function receiptText(photo: Blob): Promise<string> {
  const w = await engine();
  const r = await w.recognize(photo);
  return r.data.text ?? "";
}
