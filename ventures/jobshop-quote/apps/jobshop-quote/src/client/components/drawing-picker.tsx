// The drawing, rendered in the browser (pdf.js), for the inspector to click where a row's balloon
// goes: a dimension drawn as lines has no text to find, and a balloon the text search put in the
// wrong place can be moved. The click is kept as a point in the page's PDF user space, the same
// space the ballooned drawing is drawn in (shared/fai-balloons.ts), so the balloon lands exactly where
// the inspector clicked whatever the zoom or the page's rotation.
//
// pdf.js is loaded only when the picker first opens, so the rest of the app does not carry it. The
// file is fetched from the app's own download route with the session cookie; nothing leaves the
// browser but the saved point.

import { useEffect, useRef, useState } from "react";
import { Button, ErrorText } from "./ui";

export interface DrawingPoint {
  page: number;
  x: number;
  y: number;
}

export type PdfJs = typeof import("pdfjs-dist");
export type PdfDoc = Awaited<ReturnType<PdfJs["getDocument"]>["promise"]>;

let pdfjsLoad: Promise<PdfJs> | null = null;
async function loadPdfJs(): Promise<PdfJs> {
  pdfjsLoad ??= (async () => {
    const lib = await import("pdfjs-dist");
    lib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    return lib;
  })();
  return pdfjsLoad;
}

// One open document per drawing URL, kept while the screen is open.
const docs = new Map<string, Promise<PdfDoc>>();
export function openDoc(url: string): Promise<PdfDoc> {
  let p = docs.get(url);
  if (!p) {
    p = (async () => {
      const lib = await loadPdfJs();
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error(`The drawing could not be loaded (${res.status}).`);
      const data = new Uint8Array(await res.arrayBuffer());
      return lib.getDocument({ data, enableXfa: false }).promise;
    })();
    p.catch(() => docs.delete(url));
    docs.set(url, p);
  }
  return p;
}

/** Points on the page as fractions of the rendered viewport, for markers that scale with it. */
interface Marker {
  label: string;
  left: number;
  top: number;
  current: boolean;
}

export function DrawingPicker({
  url,
  label,
  current,
  others,
  onPick,
  onClear,
  onClose,
}: {
  /** The drawing's download URL. */
  url: string;
  /** The row number the balloon is for. */
  label: string;
  current?: DrawingPoint;
  /** Other rows' clicked spots, shown so balloons are not stacked. */
  others: { label: string; at: DrawingPoint }[];
  onPick: (p: DrawingPoint) => void;
  onClear?: () => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [pageIndex, setPageIndex] = useState(current?.page ?? 0);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(true);
  // The rendered page's viewport, kept for converting clicks and markers.
  const viewportRef = useRef<{
    width: number;
    height: number;
    toPdf: (x: number, y: number) => number[];
    toView: (x: number, y: number) => number[];
  } | null>(null);
  const [markers, setMarkers] = useState<Marker[]>([]);

  useEffect(() => {
    let live = true;
    openDoc(url)
      .then((d) => live && setDoc(d))
      .catch((e: unknown) => live && setError(e instanceof Error ? e : new Error(String(e))));
    return () => {
      live = false;
    };
  }, [url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!doc || !canvasRef.current) return;
    let live = true;
    let task: { cancel: () => void } | null = null;
    setBusy(true);
    (async () => {
      const page = await doc.getPage(Math.min(pageIndex, doc.numPages - 1) + 1);
      if (!live || !canvasRef.current) return;
      const base = page.getViewport({ scale: 1 });
      // Fit the page to the window's width, but render sharp enough to read callouts.
      const fit = Math.min(1600, window.innerWidth - 48) / base.width;
      const viewport = page.getViewport({ scale: Math.max(0.5, Math.min(4, fit)) });
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const canvas = canvasRef.current;
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      const t = page.render({ canvas, viewport, transform: [dpr, 0, 0, dpr, 0, 0] });
      task = t;
      await t.promise;
      if (!live) return;
      viewportRef.current = {
        width: viewport.width,
        height: viewport.height,
        toPdf: (x, y) => viewport.convertToPdfPoint(x, y) as number[],
        toView: (x, y) => viewport.convertToViewportPoint(x, y) as number[],
      };
      setBusy(false);
    })().catch((e: unknown) => {
      if (live && !(e instanceof Error && e.name === "RenderingCancelledException"))
        setError(e instanceof Error ? e : new Error(String(e)));
    });
    return () => {
      live = false;
      task?.cancel();
    };
  }, [doc, pageIndex]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (busy || !vp) return;
    const all = [
      ...others.map((o) => ({ ...o, current: false })),
      ...(current ? [{ label, at: current, current: true }] : []),
    ];
    setMarkers(
      all
        .filter((m) => m.at.page === pageIndex)
        .map((m) => {
          const [vx = 0, vy = 0] = vp.toView(m.at.x, m.at.y);
          return {
            label: m.label,
            left: (vx / vp.width) * 100,
            top: (vy / vp.height) * 100,
            current: m.current,
          };
        }),
    );
  }, [busy, others, current, label, pageIndex]);

  const click = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const vp = viewportRef.current;
    if (!vp || busy) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) * vp.width) / rect.width;
    const vy = ((e.clientY - rect.top) * vp.height) / rect.height;
    const [x = 0, y = 0] = vp.toPdf(vx, vy);
    onPick({ page: pageIndex, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Place balloon ${label} on the drawing`}
      className="fixed inset-0 z-50 flex flex-col bg-stone-900/70 p-2 sm:p-4"
      data-testid="fai-picker"
    >
      <div className="flex flex-wrap items-center gap-3 rounded-t bg-white p-2 text-sm">
        <strong>Click where balloon {label} goes</strong>
        <span className="text-stone-600">
          Click on the feature or just beside its callout. The balloon is drawn there on the
          ballooned drawing.
        </span>
        {doc && doc.numPages > 1 && (
          <label className="flex items-center gap-1">
            Sheet
            <select
              className="rounded border border-stone-300 px-1"
              value={pageIndex}
              onChange={(e) => setPageIndex(Number(e.target.value))}
            >
              {Array.from({ length: doc.numPages }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: pages are their index
                <option key={i} value={i}>
                  {i + 1} of {doc.numPages}
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="ml-auto flex gap-2">
          {onClear && current && (
            <Button variant="secondary" onClick={onClear}>
              Remove the clicked spot
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </span>
      </div>
      <div className="flex-1 overflow-auto rounded-b bg-stone-200 p-2">
        {error && <ErrorText error={error} />}
        {!error && busy && <p className="text-sm text-stone-700">Loading the drawing…</p>}
        <div className="relative inline-block">
          <canvas
            ref={canvasRef}
            onClick={click}
            className="block max-w-none cursor-crosshair bg-white shadow"
            data-testid="fai-picker-canvas"
          />
          {!busy &&
            markers.map((m) => (
              <span
                key={`${m.label}-${m.current}`}
                className={`pointer-events-none absolute flex h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 px-1 text-xs font-bold ${
                  m.current
                    ? "border-red-700 bg-white text-red-800"
                    : "border-stone-500 bg-white/80 text-stone-600"
                }`}
                style={{ left: `${m.left}%`, top: `${m.top}%` }}
              >
                {m.label}
              </span>
            ))}
        </div>
      </div>
    </div>
  );
}
