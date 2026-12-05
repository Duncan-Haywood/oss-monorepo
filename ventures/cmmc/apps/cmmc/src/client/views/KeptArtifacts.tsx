// Files the shop keeps on its own systems (they hold CUI, or are too large to upload). The browser
// hashes the file with Web Crypto and sends only its name, size and SHA-256, so the contents never
// leave the computer. Each one joins the artifact hash list a C3PAO uploads to eMASS
// (32 CFR 170.17(c)(4)) beside the uploaded evidence.

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import type { KeptArtifact } from "../lib/types";
import { btnCls, Card, ErrorText, inputCls } from "../ui";

/** Web Crypto digests a whole buffer in memory, so very large files are refused before reading. */
export const MAX_HASH_BYTES = 2 * 1024 ** 3;

const hex = (buf: ArrayBuffer) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** The file's SHA-256 as 64 lowercase hex characters, computed in this browser. */
export async function sha256OfFile(file: Blob): Promise<string> {
  if (file.size > MAX_HASH_BYTES)
    throw new Error(
      "This file is over 2 GB: hash it on your computer and keep it out of the list here",
    );
  return hex(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
}

export const sizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function KeptArtifactsPanel({
  orgId,
  controlId,
  items,
  canEdit,
  onChange,
}: {
  orgId: string;
  controlId: string;
  items: KeptArtifact[];
  canEdit: boolean;
  onChange: () => void;
}) {
  const [picked, setPicked] = useState<{ name: string; size: number; sha256: string } | null>(null);
  const [hashing, setHashing] = useState(false);
  const [hashError, setHashError] = useState<Error | null>(null);
  const [title, setTitle] = useState("");
  const [keptAt, setKeptAt] = useState("");
  const record = useMutation({
    mutationFn: () => {
      if (!picked) throw new Error("Choose a file first");
      return api<KeptArtifact>(`/api/orgs/${orgId}/evidence/kept`, {
        method: "POST",
        json: {
          fileName: picked.name,
          sizeBytes: picked.size,
          sha256: picked.sha256,
          title: title.trim() || undefined,
          controlId,
          keptAt: keptAt.trim() || undefined,
        },
      });
    },
    onSuccess: () => {
      setPicked(null);
      setTitle("");
      onChange();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/orgs/${orgId}/evidence/kept/${id}`, { method: "DELETE" }),
    onSuccess: onChange,
  });
  return (
    <Card title={`Kept on your systems (${items.length})`}>
      <p className="mb-2 text-xs text-stone-600">
        For files with CUI, or too large to upload: your browser computes the SHA-256 and only the
        file name, size and hash are saved. The file stays where it is and is listed on the artifact
        hash list beside the uploads. Keep the file unchanged: a C3PAO checks it against this hash.
      </p>
      {items.length > 0 && (
        <ul className="mb-3 divide-y divide-stone-100 text-sm">
          {items.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span>
                {k.title}
                {k.keptAt && <span className="text-stone-500"> · {k.keptAt}</span>}
              </span>
              <span className="break-all font-mono text-xs text-stone-500" title={k.sha256}>
                {sizeLabel(k.sizeBytes)} · sha256 {k.sha256.slice(0, 10)}…
              </span>
              {canEdit && (
                <button
                  type="button"
                  className="text-xs text-red-700 underline"
                  onClick={() => remove.mutate(k.id)}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            record.mutate();
          }}
        >
          <input
            type="file"
            aria-label="File to hash"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              setPicked(null);
              setHashError(null);
              if (!f) return;
              setHashing(true);
              try {
                setPicked({ name: f.name, size: f.size, sha256: await sha256OfFile(f) });
              } catch (err) {
                setHashError(err instanceof Error ? err : new Error(String(err)));
              } finally {
                setHashing(false);
              }
            }}
          />
          {hashing && <p className="text-xs text-stone-600">Hashing in this browser…</p>}
          {picked && (
            <p className="break-all font-mono text-xs text-stone-700" data-testid="kept-hash">
              {picked.name} · {sizeLabel(picked.size)} · SHA-256 {picked.sha256}
            </p>
          )}
          <input
            className={inputCls}
            placeholder="Title (e.g. MFA settings export, March)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Kept file title"
          />
          <input
            className={inputCls}
            placeholder="Where it is kept (e.g. Engineering file server, CMMC folder)"
            value={keptAt}
            onChange={(e) => setKeptAt(e.target.value)}
            aria-label="Where it is kept"
          />
          <p className="text-xs text-stone-500">
            The name, title and location are saved here: keep CUI out of them.
          </p>
          <ErrorText error={hashError ?? record.error} />
          <button type="submit" className={btnCls} disabled={!picked || record.isPending}>
            Record the hash
          </button>
        </form>
      )}
    </Card>
  );
}
