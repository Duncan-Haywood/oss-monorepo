// /sign/tm/$token — the GC representative's emailed link to sign one T&M ticket (routes/tm-sign.ts on
// the worker). No sign-in: the link is the credential. Loading the page changes nothing; the signer
// reads the work and quantities (no prices), draws a signature and confirms, which sends the POST.
import type { TmRemoteSignDto } from "@shared/api/types";
import { qtyText, tmLabel } from "@shared/tm-tickets";
import { useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SignaturePad } from "../components/signature-pad";
import { ApiError, api } from "../lib/api";

/** The signer's own calendar date, not UTC's. */
const localToday = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const CLOSED: Record<Exclude<TmRemoteSignDto["state"], "open">, string> = {
  signed: "This ticket has been signed through this link. Nothing more to do.",
  canceled: "The contractor withdrew this link. If you still need to sign, ask them for a new one.",
  expired: "This link has expired. If you still need to sign, ask the contractor for a new one.",
  closed: "This ticket was already signed or billed another way, so this link no longer signs it.",
  changed:
    "The ticket's work or quantities changed after this link was sent, so it cannot be signed here. Ask the contractor for a new link.",
};

function Ticket({ v }: { v: TmRemoteSignDto }) {
  const t = v.ticket;
  return (
    <section className="space-y-2 rounded border border-slate-200 bg-white p-4 text-sm">
      <h2 className="text-base font-semibold">
        {tmLabel(t.number)} · work on {t.workDate}
      </h2>
      <p className="whitespace-pre-wrap">{t.description}</p>
      <p className="text-slate-600">
        {[
          t.location && `At ${t.location}`,
          t.directedBy && `directed by ${t.directedBy}`,
          t.reference && `ref. ${t.reference}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <table className="w-full">
        <thead>
          <tr>
            <th className="th">Labor, material and equipment</th>
            <th className="th text-right">Quantity</th>
          </tr>
        </thead>
        <tbody>
          {t.labor.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: saved lines are an ordered list
            <tr key={`l${i}`}>
              <td className="td">{l.trade}</td>
              <td className="td text-right tabular-nums">
                {l.workers} × {qtyText(l.hoursEach)} h
              </td>
            </tr>
          ))}
          {t.material.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: saved lines are an ordered list
            <tr key={`m${i}`}>
              <td className="td">{l.description}</td>
              <td className="td text-right tabular-nums">
                {qtyText(l.quantity)} {l.unit ?? ""}
              </td>
            </tr>
          ))}
          {t.equipment.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: saved lines are an ordered list
            <tr key={`e${i}`}>
              <td className="td">{l.description}</td>
              <td className="td text-right tabular-nums">{qtyText(l.hours)} h</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tabular-nums">Labor: {qtyText(t.manHours)} man-hours.</p>
    </section>
  );
}

export function TmSignPage() {
  const { token } = useParams({ from: "/sign/tm/$token" });
  const path = `/api/tm-sign/${encodeURIComponent(token)}`;
  const [view, setView] = useState<TmRemoteSignDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [jpeg, setJpeg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    api<TmRemoteSignDto>(path)
      .then((v) => {
        setView(v);
        setName(v.signerName);
      })
      .catch((e: unknown) =>
        setError(
          e instanceof ApiError && e.status === 404
            ? "This link is not valid. Copy the whole link from the email."
            : "The ticket could not be loaded. Try again in a moment.",
        ),
      );
  }, [path]);

  if (error) return <p className="mx-auto max-w-xl p-4 text-sm text-red-700">{error}</p>;
  if (!view) return <p className="mx-auto max-w-xl p-4 text-sm text-slate-500">Loading…</p>;

  // The signature date: the signer's today, within what the ticket allows.
  let on = localToday();
  if (on > view.latestDate) on = view.latestDate;
  if (on < view.ticket.workDate) on = view.ticket.workDate;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jpeg || !confirm) return;
    setSending(true);
    setError(null);
    try {
      const v = await api<TmRemoteSignDto>(path, {
        method: "POST",
        body: {
          signedName: name.trim(),
          signedTitle: title.trim() || null,
          signedOn: on,
          signatureJpeg: jpeg,
          confirm: true,
        },
      });
      setView(v);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The signature was not saved. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold">
          Sign {tmLabel(view.ticket.number)} for {view.contractorName}
        </h1>
        <p className="text-sm text-slate-600">
          Extra work on {view.projectName}, for {view.gcName}. You sign for the work and quantities
          below, not for prices: the contractor prices the ticket and submits it as a change order.
        </p>
      </header>
      <Ticket v={view} />
      {view.state === "signed" && view.signed ? (
        <p className="rounded border border-green-300 bg-green-50 p-3 text-sm text-green-900">
          Signed by {view.signed.name}
          {view.signed.title ? `, ${view.signed.title}` : ""} on {view.signed.on}. The contractor
          has been told, and a copy of the signed ticket (no prices) was emailed to you.{" "}
          <a className="font-medium underline" href={`${path}/ticket.pdf`} download>
            Download the signed copy (PDF)
          </a>
        </p>
      ) : view.state !== "open" ? (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {CLOSED[view.state]}
        </p>
      ) : (
        <form className="space-y-3" onSubmit={submit}>
          <div className="flex flex-wrap gap-2">
            <label className="text-sm">
              Your name
              <input
                className="input block w-56"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Title
              <input
                className="input block w-44"
                placeholder="Superintendent"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
          </div>
          <SignaturePad onChange={setJpeg} />
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={confirm}
              onChange={(e) => setConfirm(e.target.checked)}
            />
            <span>
              For {view.gcName}, I saw the labor, material and equipment above used for this extra
              work on {view.ticket.workDate}. I sign electronically, dated {on}.
            </span>
          </label>
          <button
            type="submit"
            className="btn"
            disabled={sending || !jpeg || !confirm || !name.trim()}
          >
            {sending ? "Signing…" : `Sign ${tmLabel(view.ticket.number)}`}
          </button>
          <p className="text-xs text-slate-500">
            If something on the ticket is wrong, don't sign: tell {view.contractorName}, who can
            correct it and send a new link. This link expires on {view.expiresAt.slice(0, 10)}.
          </p>
        </form>
      )}
      <p className="text-xs text-slate-500">
        Sent through PayApps, pay application software for subcontractors. PayApps keeps the
        signature, your name and title, the date and the address this link was emailed to with the
        ticket, for {view.contractorName}.{" "}
        <a className="underline" href="/legal/privacy">
          Privacy policy
        </a>
      </p>
    </main>
  );
}
