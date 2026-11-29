// The signature pad the T&M ticket page (signing on the device) and the emailed signing link
// (pages/tm-sign.tsx) share.
import { useEffect, useRef } from "react";

/**
 * A signature pad: pointer strokes on a white canvas, exported as a baseline JPEG (what the PDF
 * writer embeds). `onChange` gets the base64 JPEG, or null once cleared.
 */
export function SignaturePad({ onChange }: { onChange: (jpeg: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const inked = useRef(false);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
  }, []);
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget;
    const r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * c.width) / r.width,
      y: ((e.clientY - r.top) * c.height) / r.height,
    };
  };
  const done = () => {
    if (!drawing.current) return;
    drawing.current = false;
    const c = ref.current;
    if (c && inked.current) {
      onChange(c.toDataURL("image/jpeg", 0.85).replace(/^data:image\/jpeg;base64,/, ""));
    }
  };
  const clear = () => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    inked.current = false;
    onChange(null);
  };
  return (
    <div className="space-y-1">
      <canvas
        ref={ref}
        width={600}
        height={200}
        aria-label="Signature pad: sign with a finger, stylus or mouse"
        className="block w-full max-w-md touch-none rounded border border-slate-400 bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const g = e.currentTarget.getContext("2d");
          const p = at(e);
          g?.beginPath();
          g?.moveTo(p.x, p.y);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const g = e.currentTarget.getContext("2d");
          if (!g) return;
          const p = at(e);
          g.lineWidth = 3;
          g.lineCap = "round";
          g.lineJoin = "round";
          g.strokeStyle = "#111";
          g.lineTo(p.x, p.y);
          g.stroke();
          inked.current = true;
        }}
        onPointerUp={done}
        onPointerCancel={done}
        onPointerLeave={done}
      />
      <button type="button" className="text-sm underline" onClick={clear}>
        Clear the signature
      </button>
    </div>
  );
}
