// "Read a receipt photo" on the Add-a-lot form (2026-11-29): the photo is read in the browser
// (client/lib/ocr.ts), its total, date and store are put into the form (shared/receipt-read.ts), and each
// value is shown next to the receipt line it came from so the seller can check it before saving. The photo
// itself is kept with the lot as its receipt once the lot is added, unless the seller unticks that.
import { type ReceiptReading, readReceipt } from "@shared/receipt-read";
import { useRef, useState } from "react";
import { usd } from "../lib/api";
import { OCR_ACCEPT, receiptText, warmReceiptReader } from "../lib/ocr";

export function ReceiptPhotoReader({
  today,
  onRead,
}: {
  today: string;
  onRead: (reading: ReceiptReading, photo: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "reading"; name: string }
    | { kind: "read"; reading: ReceiptReading }
    | { kind: "error"; message: string }
  >({ kind: "idle" });

  async function read(photo: File) {
    setState({ kind: "reading", name: photo.name });
    try {
      const reading = readReceipt(await receiptText(photo), today);
      setState({ kind: "read", reading });
      onRead(reading, photo);
    } catch (e) {
      setState({
        kind: "error",
        message: `The photo could not be read here (${e instanceof Error ? e.message : String(e)}). Type the total and date from the receipt instead.`,
      });
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  const r = state.kind === "read" ? state.reading : null;
  return (
    <div className="space-y-1 rounded border border-dashed border-stone-300 p-2 text-sm">
      <label className="inline-flex flex-wrap items-center gap-2">
        <span className="btn">
          {state.kind === "reading" ? "Reading the photo…" : "Fill from a receipt photo"}
        </span>
        <input
          ref={input}
          className="sr-only"
          type="file"
          accept={OCR_ACCEPT}
          disabled={state.kind === "reading"}
          // Opening the picker starts the engine's download, so it overlaps the seller choosing the photo.
          onClick={warmReceiptReader}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void read(f);
          }}
        />
        <span className="text-xs text-stone-500">
          Read on this device; the photo is not sent anywhere to be read. The first time, opening
          the picker starts loading about 7 MB.
        </span>
      </label>
      {r && (
        <ul className="space-y-0.5 text-xs" aria-live="polite">
          <li>
            Total:{" "}
            {r.total ? (
              <>
                <strong>{usd(r.total.value)}</strong> from “{r.total.line}”
                {r.total.basis === "payment" && " (the card line: no total line was read)"}
                {r.total.basis === "largest" &&
                  " (the largest amount on the receipt: no total line was read, so check it)"}
              </>
            ) : (
              "not read; type it in"
            )}
          </li>
          <li>
            Date:{" "}
            {r.date ? (
              <>
                <strong>{r.date.value}</strong> from “{r.date.line}”
              </>
            ) : (
              "not read; today is filled in"
            )}
          </li>
          <li>Where: {r.store ? <strong>{r.store.value}</strong> : "not read"}</li>
          <li className="text-stone-500">
            Check each one against the receipt before adding the lot.
          </li>
        </ul>
      )}
      {state.kind === "error" && <p className="text-xs text-red-700">{state.message}</p>}
    </div>
  );
}
