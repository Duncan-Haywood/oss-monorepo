// First article, part 2: the inspection screen for one drawing. The drafted Form 3 rows come from the
// drawing's text (shared/fai-characteristics.ts); the inspector enters the zone, designator, result,
// tooling and nonconformance number per row, marks false reads as not a characteristic, adds rows
// the draft missed, and sees each row's accept / reject as they type (shared/fai-results.ts judges
// it, the same code the server and the CSV use). Saved per drawing file.

import type { ZoneGrid } from "@shared/drawing-zones";
import {
  type Form2Entry,
  type Form2Row,
  type FormsDraft,
  form2Key,
  MAX_FORM2_FIELD,
} from "@shared/fai-forms";
import { draftFromOcr, MAX_OCR_SHEETS, type OcrDraft } from "@shared/fai-ocr";
import {
  addedNumbers,
  buildRows,
  type FaiAddedRow,
  type FaiEntry,
  type FaiRowDto,
  type FaiSheetDto,
  MAX_ADDED_ROWS,
  MAX_FIELD_LENGTH,
  MAX_PARTS,
  MAX_REQUIREMENT_LENGTH,
  MAX_RESULT_LENGTH,
  partCount,
  partLabel,
  partResult,
  summarise,
  summariseParts,
} from "@shared/fai-results";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { DrawingPicker } from "../components/drawing-picker";
import { Badge, Button, Card, ErrorText, Field, Input, Select } from "../components/ui";
import { api, orgApi, queryClient } from "../lib/api";
import { canEstimate, useOrg, useOrgId } from "./layout";

type FormsDto = FormsDraft & {
  fileName: string;
  entries: Record<string, Form2Entry>;
  updatedAt: string | null;
};

const TONE = { accept: "green", reject: "red", open: "amber", "n/a": "stone" } as const;

const fmtLimit = (n: number | null) => (n === null ? "" : String(n));

export function FirstArticlePage() {
  const orgId = useOrgId();
  const { rfqId, fileId } = useParams({ strict: false }) as { rfqId: string; fileId: string };
  const org = useOrg(orgId);
  const editable = canEstimate(org.data?.role);
  const key = ["first-article", orgId, rfqId, fileId];
  const path = orgApi(orgId, `/rfqs/${rfqId}/files/${fileId}/first-article`);
  const sheet = useQuery({ queryKey: key, queryFn: () => api<FaiSheetDto>(path) });
  const [entries, setEntries] = useState<Record<string, FaiEntry>>({});
  const [added, setAdded] = useState<FaiAddedRow[]>([]);
  // Serial numbers of the parts inspected on this sheet; two or more give each its own results.
  const [parts, setParts] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  // The row whose balloon is being placed on the drawing.
  const [picking, setPicking] = useState<string | null>(null);
  // Border grids read in this browser and not yet saved, by 0-based sheet.
  const [grids, setGrids] = useState<Record<string, ZoneGrid> | null>(null);

  useEffect(() => {
    if (!sheet.data) return;
    setGrids(null);
    setEntries(Object.fromEntries(sheet.data.rows.map((r) => [r.no, r.entry])));
    setAdded(sheet.data.added);
    setParts(sheet.data.parts ?? []);
    setDirty(false);
  }, [sheet.data]);

  const draft = useMemo(
    () => (sheet.data?.rows ?? []).filter((r) => r.kind !== "added"),
    [sheet.data],
  );
  const rows = useMemo(
    () => buildRows(draft, added, entries, parts),
    [draft, added, entries, parts],
  );
  const summary = summarise(rows);
  const perPart = summariseParts(rows, parts);
  const nParts = partCount(parts);

  const save = useMutation({
    mutationFn: () =>
      api<FaiSheetDto>(path, {
        method: "PUT",
        body: { entries, added, parts, ...(grids ? { grids } : {}) } as Record<string, unknown>,
      }),
    onSuccess: (d) => queryClient.setQueryData(key, d),
  });

  const setEntry = (no: string, patch: Partial<FaiEntry>) => {
    setEntries((e) => ({ ...e, [no]: { ...e[no], ...patch } }));
    setDirty(true);
  };
  const setSerial = (i: number, v: string) => {
    setParts((p) => {
      const next = p.length ? [...p] : [""];
      next[i] = v;
      return next;
    });
    setDirty(true);
  };
  const addPart = () => {
    setParts((p) => [...(p.length ? p : [""]), ""].slice(0, MAX_PARTS));
    setDirty(true);
  };
  // A part taken off the sheet takes its results and its own NCR with it; the parts after it move up one place.
  const removePart = (i: number) => {
    const n = partCount(parts);
    setEntries((e) => {
      const next: Record<string, FaiEntry> = {};
      for (const [no, en] of Object.entries(e)) {
        const all = Array.from({ length: n }, (_, k) => partResult(en, k));
        all.splice(i, 1);
        const [first, ...more] = all;
        // Its own nonconformance number goes with it too.
        const ncrs = Array.from({ length: n }, (_, k) => en.partNcr?.[k] ?? "");
        ncrs.splice(i, 1);
        next[no] = {
          ...en,
          result: first ?? "",
          more: more.length > 0 ? more : undefined,
          partNcr: ncrs.some((x) => x.trim()) ? ncrs : undefined,
        };
      }
      return next;
    });
    setParts((p) => p.filter((_, k) => k !== i));
    setDirty(true);
  };
  const removeAdded = (index: number) => {
    // Added rows are numbered in order, so the entries of the rows after it move up one number.
    const nos = addedNumbers(draft, added.length);
    setEntries((e) => {
      const next = { ...e };
      for (let i = index; i < nos.length; i++) {
        const to = nos[i] as string;
        const from = nos[i + 1];
        if (from && e[from]) next[to] = e[from] as FaiEntry;
        else delete next[to];
      }
      return next;
    });
    setAdded((a) => a.filter((_, i) => i !== index));
    setDirty(true);
  };

  if (sheet.isLoading) return <p className="text-sm text-stone-600">Loading…</p>;
  if (sheet.error) return <ErrorText error={sheet.error} />;
  const s = sheet.data as FaiSheetDto;
  // Zones read from the drawing's border, for rows whose Zone is still empty.
  const zoneFills = Object.entries(s.zones ?? {}).filter(
    ([no]) => !entries[no]?.location?.trim() && !entries[no]?.notApplicable,
  );
  const fillZones = () => {
    setEntries((e) => {
      const next = { ...e };
      for (const [no, zone] of zoneFills) next[no] = { ...next[no], location: zone };
      return next;
    });
    setDirty(true);
  };
  const clicked = Object.entries(entries)
    .filter(([, e]) => e?.at && !e.notApplicable)
    .map(([no, e]) => ({ label: no, at: e.at as NonNullable<FaiEntry["at"]> }));
  const shown = openOnly
    ? rows.filter((r) => r.verdict === "open" || r.verdict === "reject")
    : rows;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        <Link
          to="/app/$orgId/rfqs/$rfqId"
          params={{ orgId, rfqId }}
          className="text-sky-800 underline"
        >
          ← Back to the RFQ
        </Link>
      </p>
      <Card
        title={`First article: ${s.fileName}`}
        actions={
          <span className="flex flex-wrap gap-3">
            <a
              className="text-sm text-sky-800 underline"
              href={orgApi(orgId, `/rfqs/${rfqId}/files/${fileId}/form3.csv`)}
            >
              Form 3 (CSV){dirty ? ", as last saved" : ""}
            </a>
            {s.pdf && (
              <a
                className="text-sm text-sky-800 underline"
                href={orgApi(orgId, `/rfqs/${rfqId}/files/${fileId}/ballooned.pdf`)}
                title="The drawing with a numbered balloon beside each row found in its text, added rows included; rows marked not a characteristic get none"
                data-testid="fai-ballooned"
              >
                Ballooned drawing (PDF){dirty ? ", as last saved" : ""}
              </a>
            )}
          </span>
        }
      >
        <p className="mb-2 text-sm text-stone-600">
          Part {s.partNumber ?? "(not matched)"}
          {s.revision ? `, revision ${s.revision}` : ""}. The rows were listed from the
          drawing&apos;s text: check each against the drawing, mark false reads as not a
          characteristic and add what the text missed (dimensions drawn as geometry, basic
          dimensions, frames drawn as lines). A measured result is judged against the row&apos;s
          limits; a checked row (thread gauge, note, certificate) needs accept or reject in words.
          The verdicts are arithmetic, not a sign-off: the inspector signs the report.
        </p>
        {s.scanned && (
          <p className="mb-2 text-sm text-amber-800" data-testid="fai-scanned">
            This drawing is a scan with no text layer, so no rows were listed from its text. Use
            &quot;Read the scan&quot; below to list rows by OCR in your browser, or add each
            characteristic by hand (dimension, limits and unit), then use &quot;place on
            drawing&quot; on its row to click where it is: its balloon goes on that spot, and its
            zone is read from the click where the border has one. Save, then download the ballooned
            drawing and Form 3.
          </p>
        )}
        {s.general.map((g) => (
          <p key={g} className="text-sm text-stone-700">
            General tolerance (shown, not applied to any row): {g}
          </p>
        ))}
        {s.truncated && (
          <p className="text-sm text-amber-800">
            The drawing had more characteristics than the list holds; only the first ones are
            listed.
          </p>
        )}
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm" data-testid="fai-summary">
          <Badge tone="green">{summary.accepted} accepted</Badge>
          <Badge tone="red">{summary.rejected} rejected</Badge>
          <Badge tone="amber">{summary.open} open</Badge>
          {summary.notApplicable > 0 && <Badge>{summary.notApplicable} not a characteristic</Badge>}
          {summary.rejectsWithoutNcr > 0 && (
            <span className="text-red-800">
              {summary.rejectsWithoutNcr} reject(s) need a nonconformance number
            </span>
          )}
          {summary.complete && <span className="text-green-800">Every row judged.</span>}
        </p>
        {perPart.length > 0 && (
          <ul
            className="mt-1 flex flex-wrap gap-x-4 text-xs text-stone-700"
            data-testid="fai-parts-summary"
          >
            {perPart.map((p) => (
              <li key={p.label}>
                {p.label}: {p.accepted} accepted, {p.rejected} rejected, {p.open} open
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap items-end gap-2 text-sm" data-testid="fai-parts">
          <span className="text-stone-600">
            {nParts > 1 ? `${nParts} parts on this sheet:` : "Serial number:"}
          </span>
          {(parts.length ? parts : [""]).map((p, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a part is its place on the sheet
            <span key={`part-${i + 1}`} className="flex items-center gap-1">
              <Input
                aria-label={`Serial number of part ${i + 1}`}
                className="w-28"
                value={p}
                placeholder={nParts > 1 ? `part ${i + 1}` : "optional"}
                maxLength={MAX_FIELD_LENGTH}
                disabled={!editable}
                onChange={(ev) => setSerial(i, ev.target.value)}
              />
              {editable && nParts > 1 && (
                <button
                  type="button"
                  className="text-xs text-red-700 underline"
                  onClick={() => removePart(i)}
                  data-testid={`fai-remove-part-${i + 1}`}
                >
                  remove
                </button>
              )}
            </span>
          ))}
          {editable && nParts < MAX_PARTS && (
            <Button variant="secondary" onClick={addPart} data-testid="fai-add-part">
              Add a part
            </Button>
          )}
          <span className="basis-full text-xs text-stone-500">
            When the PO asks for more than one piece measured (the first three off, one per cavity
            or fixture), add a part for each: every row gets a result per part, a row rejects if any
            part does, and the CSV has a Results column per serial number.
          </span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {editable && (
            <Button onClick={() => save.mutate()} disabled={save.isPending || !dirty}>
              {save.isPending ? "Saving…" : dirty ? "Save results" : "Saved"}
            </Button>
          )}
          {editable && zoneFills.length > 0 && (
            <Button variant="secondary" onClick={fillZones} data-testid="fai-fill-zones">
              Fill {zoneFills.length} zone{zoneFills.length === 1 ? "" : "s"} from the
              drawing&apos;s border
            </Button>
          )}
          <label className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => setOpenOnly(e.target.checked)}
            />
            Only open and rejected rows
          </label>
          <ErrorText error={save.error} />
        </div>
        {editable && s.pdf && !s.scanned && rows.length > 0 && (
          <BorderReader
            url={orgApi(orgId, `/rfqs/${rfqId}/files/${fileId}/download`)}
            unread={s.bordersUnread ?? []}
            read={s.bordersRead ?? []}
            onRead={(g) => {
              setGrids((old) => ({ ...(old ?? {}), ...g }));
              setDirty(true);
            }}
          />
        )}
      </Card>

      <Card title="Characteristics">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <thead className="text-xs text-stone-500">
              <tr>
                <th className="p-1">No.</th>
                <th className="p-1">Requirement</th>
                <th className="p-1">Limits</th>
                <th className="p-1">Zone</th>
                <th className="p-1">{nParts > 1 ? "Results" : "Result"}</th>
                <th className="p-1">Tooling</th>
                <th className="p-1">NCR</th>
                <th className="p-1">Verdict</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <Row
                  key={r.no}
                  r={r}
                  zone={s.zones?.[r.no]}
                  parts={parts}
                  onDrawing={
                    dirty
                      ? undefined
                      : (s.byZone ?? []).includes(r.no)
                        ? "zone"
                        : r.kind === "added"
                          ? (s.addedFound ?? []).includes(r.no)
                            ? "text"
                            : "missing"
                          : undefined
                  }
                  editable={editable}
                  onPlace={editable && s.pdf ? () => setPicking(r.no) : undefined}
                  onChange={(patch) => setEntry(r.no, patch)}
                  onRemove={
                    r.kind === "added"
                      ? () => removeAdded(rows.filter((x) => x.kind === "added").indexOf(r))
                      : undefined
                  }
                />
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {editable && s.scanned && (
        <ScanReader
          url={orgApi(orgId, `/rfqs/${rfqId}/files/${fileId}/download`)}
          taken={rows.map((r) => r.requirement)}
          room={MAX_ADDED_ROWS - added.length}
          onAdd={(picked) => {
            const nos = addedNumbers(draft, added.length + picked.length).slice(added.length);
            setAdded((x) => [...x, ...picked.map((p) => p.row)]);
            setEntries((e) => {
              const next = { ...e };
              picked.forEach((p, i) => {
                const no = nos[i];
                if (no && p.at) next[no] = { ...next[no], at: p.at };
                // The zone read from the scan's border, unless the inspector typed one.
                if (no && p.zone && !next[no]?.location?.trim())
                  next[no] = { ...next[no], location: p.zone };
              });
              return next;
            });
            setDirty(true);
          }}
        />
      )}

      {editable && (
        <AddRow
          onAdd={(a) => {
            setAdded((x) => [...x, a]);
            setDirty(true);
          }}
        />
      )}

      <FormsCard orgId={orgId} rfqId={rfqId} fileId={fileId} editable={editable} />

      {picking && (
        <DrawingPicker
          url={orgApi(orgId, `/rfqs/${rfqId}/files/${fileId}/download`)}
          label={picking.split(".")[0] ?? picking}
          current={entries[picking]?.at}
          others={clicked
            .filter((c) => c.label !== picking)
            .map((c) => ({ ...c, label: c.label.split(".")[0] ?? c.label }))}
          onPick={(at) => {
            setEntry(picking, { at });
            setPicking(null);
          }}
          onClear={() => {
            setEntry(picking, { at: undefined });
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </div>
  );
}

const FORM2_KIND = {
  material: "Material",
  "special process": "Special process",
  "functional test": "Functional test",
} as const;

/** Part 2b: AS9102 Forms 1 and 2 drafted from the RFQ, the shop, the won quote and the drawing. */
function FormsCard({
  orgId,
  rfqId,
  fileId,
  editable,
}: {
  orgId: string;
  rfqId: string;
  fileId: string;
  editable: boolean;
}) {
  const key = ["first-article-forms", orgId, rfqId, fileId];
  const path = orgApi(orgId, `/rfqs/${rfqId}/files/${fileId}/first-article/forms`);
  const forms = useQuery({ queryKey: key, queryFn: () => api<FormsDto>(path) });
  const [entries, setEntries] = useState<Record<string, Form2Entry>>({});
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!forms.data) return;
    setEntries(forms.data.entries ?? {});
    setDirty(false);
  }, [forms.data]);
  const save = useMutation({
    mutationFn: () =>
      api<FormsDto>(path, { method: "PUT", body: { entries } as Record<string, unknown> }),
    onSuccess: (d) => queryClient.setQueryData(key, d),
  });
  const setEntry = (r: Form2Row, patch: Partial<Form2Entry>) => {
    const k = form2Key(r);
    setEntries((e) => ({ ...e, [k]: { ...e[k], ...patch } }));
    setDirty(true);
  };
  return (
    <Card
      title="Forms 1 and 2"
      actions={
        <a
          className="text-sm text-sky-800 underline"
          href={orgApi(orgId, `/rfqs/${rfqId}/files/${fileId}/forms-1-2.csv`)}
        >
          Forms 1 and 2 (CSV){dirty ? ", as last saved" : ""}
        </a>
      }
    >
      {forms.isLoading && <p className="text-sm text-stone-600">Loading…</p>}
      {forms.error && <ErrorText error={forms.error} />}
      {forms.data && (
        <div className="flex flex-col gap-3" data-testid="fai-forms">
          <p className="text-sm text-stone-600">
            Form 1 is filled from the RFQ&apos;s part, your shop name, the won quote&apos;s PO
            number and the drawing&apos;s title block. Form 2 lists each material, special process
            and functional test the drawing&apos;s text calls up, with its specification, and the
            part&apos;s outside-service steps from the quote (a step the drawing did not call up is
            added with a check). A supplier code saved on the rate card&apos;s outside-service step
            fills its row. Enter each row&apos;s supplier code, approval and certificate number here
            as the certificates come back; they are saved with this drawing and go in the CSV. Blank
            Form 1 fields are ones these records cannot know (serial number, supplier code,
            signatures). Check every Form 2 row against the drawing and attach each certificate.
          </p>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            {forms.data.form1.map((f) => (
              <div key={f.label} className="flex gap-2">
                <dt className="min-w-[11rem] text-stone-500">{f.label}</dt>
                <dd>
                  {f.value || <span className="text-stone-400">blank</span>}{" "}
                  <span className="text-xs text-stone-500">({f.from})</span>
                </dd>
              </div>
            ))}
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-xs text-stone-500">
                <tr>
                  <th className="py-1 pr-2">No.</th>
                  <th className="py-1 pr-2">Type</th>
                  <th className="py-1 pr-2">Material or process</th>
                  <th className="py-1 pr-2">Specification</th>
                  <th className="py-1 pr-2">Code</th>
                  <th className="py-1 pr-2">Supplier code / test procedure</th>
                  <th className="py-1 pr-2">Approval / report no.</th>
                  <th className="py-1 pr-2">Certificate no.</th>
                  <th className="py-1 pr-2">From</th>
                </tr>
              </thead>
              <tbody>
                {forms.data.form2.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-1 text-stone-600">
                      No material or process was read from the drawing&apos;s text: list them from
                      the drawing.
                    </td>
                  </tr>
                )}
                {forms.data.form2.map((r) => (
                  <tr key={r.no} className="border-t border-stone-200 align-top">
                    <td className="py-1 pr-2">{r.no}</td>
                    <td className="py-1 pr-2">{FORM2_KIND[r.kind]}</td>
                    <td className="py-1 pr-2">{r.name}</td>
                    <td className="py-1 pr-2">{r.spec ?? "—"}</td>
                    <td className="py-1 pr-2">{r.code ?? ""}</td>
                    <Form2Cells
                      r={r}
                      e={entries[form2Key(r)] ?? {}}
                      editable={editable}
                      onChange={(patch) => setEntry(r, patch)}
                    />
                    <td className="py-1 pr-2 text-xs text-stone-600">
                      {r.line ? `line ${r.line}: ` : ""}
                      {r.source}
                      {r.outsideService && (
                        <div className="text-stone-700">
                          Outside service on the quote: {r.outsideService}
                        </div>
                      )}
                      {r.check && <div className="text-amber-800">{r.check}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {forms.data.standards.length > 0 && (
            <p className="text-xs text-stone-600">
              Drawing standards (not Form 2 rows): {forms.data.standards.join("; ")}
            </p>
          )}
          {forms.data.outsideUnplaced?.length > 0 && (
            <p className="text-xs text-amber-800">
              Outside services on the quote not placed on Form 2:{" "}
              {forms.data.outsideUnplaced.join("; ")}. Add any that is a special process to the form
              by hand.
            </p>
          )}
          {editable && forms.data.form2.length > 0 && (
            <div className="flex items-center gap-2">
              <Button disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
                {save.isPending ? "Saving…" : "Save Form 2 entries"}
              </Button>
              {forms.data.updatedAt && !dirty && (
                <span className="text-xs text-stone-500">
                  Saved {new Date(forms.data.updatedAt).toLocaleString()}
                </span>
              )}
              <ErrorText error={save.error} />
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/** The Form 2 columns the quality person fills: supplier code, approval and certificate, or a test's procedure and report. */
function Form2Cells({
  r,
  e,
  editable,
  onChange,
}: {
  r: Form2Row;
  e: Form2Entry;
  editable: boolean;
  onChange: (patch: Partial<Form2Entry>) => void;
}) {
  const box = (k: keyof Form2Entry, label: string, placeholder?: string) =>
    editable ? (
      <Input
        aria-label={`${label} for Form 2 row ${r.no}`}
        className="w-32"
        value={e[k] ?? ""}
        placeholder={placeholder}
        maxLength={MAX_FORM2_FIELD}
        onChange={(ev) => onChange({ [k]: ev.target.value })}
      />
    ) : (
      <span>{e[k] ?? ""}</span>
    );
  if (r.kind === "functional test") {
    return (
      <>
        <td className="py-1 pr-2">{box("procedure", "Test procedure number", r.spec ?? "")}</td>
        <td className="py-1 pr-2">{box("report", "Acceptance report number")}</td>
        <td className="py-1 pr-2" />
      </>
    );
  }
  return (
    <>
      <td className="py-1 pr-2">
        {r.kind === "special process" ? box("supplierCode", "Special process supplier code") : ""}
        {r.kind === "special process" && r.supplierCode && e.supplierCode === r.supplierCode && (
          <div className="text-xs text-stone-500">from the rate card</div>
        )}
      </td>
      <td className="py-1 pr-2">
        {box("approval", "Customer approval verification", "Yes / N/A")}
      </td>
      <td className="py-1 pr-2">{box("certNumber", "Certificate of conformance number")}</td>
    </>
  );
}

function Row({
  r,
  zone,
  parts,
  onDrawing,
  editable,
  onPlace,
  onChange,
  onRemove,
}: {
  r: FaiRowDto;
  zone?: string;
  /** The sheet's serial numbers: two or more give the row a result box per part. */
  parts: string[];
  /**
   * As last saved: the row's balloon is beside its text ("text"), in the zone typed for it
   * ("zone"), or not drawn ("missing", an added row whose text was not found and no zone typed).
   */
  onDrawing?: "text" | "zone" | "missing";
  editable: boolean;
  /** Opens the drawing to click where this row's balloon goes (PDF drawings, editors only). */
  onPlace?: () => void;
  onChange: (patch: Partial<FaiEntry>) => void;
  onRemove?: () => void;
}) {
  const e = r.entry;
  const na = e.notApplicable === true;
  const limits =
    r.record === "value"
      ? `${fmtLimit(r.lower)}${r.lower !== null || r.upper !== null ? " to " : ""}${fmtLimit(r.upper)}${r.unit ? ` ${r.unit}` : ""}`
      : "accept / reject";
  const text = (k: "location" | "result" | "tooling" | "ncr", max: number, width: string) => (
    <Input
      aria-label={`${k} for ${r.no}`}
      className={width}
      value={e[k] ?? ""}
      placeholder={k === "location" ? zone : undefined}
      title={k === "location" && zone ? `Read from the drawing's border: ${zone}` : undefined}
      maxLength={max}
      disabled={!editable || na}
      onChange={(ev) => onChange({ [k]: ev.target.value })}
    />
  );
  return (
    <tr className={`border-t border-stone-100 align-top ${na ? "text-stone-400" : ""}`}>
      <td className="p-1 font-mono">{r.no}</td>
      <td className="p-1">
        {r.requirement}
        <div className="text-xs text-stone-500">
          {r.kind === "added" ? "added by the inspector" : `drawing text line ${r.line}`}
          {onDrawing === "text" && (
            <span className="ml-1 text-green-800" data-testid={`fai-found-${r.no}`}>
              , found on the drawing (ballooned)
            </span>
          )}
          {e.at && !na && (
            <span className="ml-1 text-sky-800" data-testid={`fai-clicked-${r.no}`}>
              , ballooned where you clicked (sheet {e.at.page + 1})
            </span>
          )}
          {!e.at && onDrawing === "zone" && (
            <span className="ml-1 text-sky-800" data-testid={`fai-byzone-${r.no}`}>
              , ballooned in zone {e.location}, not at the feature: check it on the ballooned
              drawing
            </span>
          )}
          {!e.at && onDrawing === "missing" && (
            <span className="ml-1 text-amber-800" data-testid={`fai-notfound-${r.no}`}>
              , not found in the drawing&apos;s text: click its spot on the drawing, or type its
              zone (C4) to balloon it there
            </span>
          )}
          {onPlace && !na && (
            <button
              type="button"
              className="ml-2 text-sky-800 underline"
              onClick={onPlace}
              data-testid={`fai-place-${r.no}`}
            >
              {e.at ? "move balloon" : "place on drawing"}
            </button>
          )}
          {editable && r.kind !== "added" && (
            <label className="ml-2 inline-flex items-center gap-1">
              <input
                type="checkbox"
                checked={na}
                onChange={(ev) => onChange({ notApplicable: ev.target.checked })}
              />
              not a characteristic
            </label>
          )}
          {onRemove && (
            <button type="button" className="ml-2 text-red-700 underline" onClick={onRemove}>
              remove
            </button>
          )}
        </div>
      </td>
      <td className="p-1 whitespace-nowrap">{limits}</td>
      <td className="p-1">{text("location", MAX_FIELD_LENGTH, "w-16")}</td>
      <td className="p-1">
        {partCount(parts) > 1 ? (
          <div className="flex flex-col gap-1">
            {Array.from({ length: partCount(parts) }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a part is its place on the sheet
              <div key={`r-${i + 1}`} className="flex items-center gap-1 text-xs">
                <span className="w-16 truncate text-stone-500" title={partLabel(parts, i)}>
                  {partLabel(parts, i)}
                </span>
                <Input
                  aria-label={`result for ${r.no}, ${partLabel(parts, i)}`}
                  className="w-28"
                  value={partResult(e, i)}
                  maxLength={MAX_RESULT_LENGTH}
                  disabled={!editable || na}
                  onChange={(ev) => {
                    if (i === 0) return onChange({ result: ev.target.value });
                    const more = Array.from(
                      { length: partCount(parts) - 1 },
                      (_, k) => e.more?.[k] ?? "",
                    );
                    more[i - 1] = ev.target.value;
                    onChange({ more });
                  }}
                />
                {r.perPart?.[i] && r.perPart[i] !== "accept" && r.perPart[i] !== "n/a" && (
                  <span className={r.perPart[i] === "reject" ? "text-red-700" : "text-amber-700"}>
                    {r.perPart[i]}
                  </span>
                )}
                {(r.perPart?.[i] === "reject" || e.partNcr?.[i]) && (
                  <Input
                    aria-label={`nonconformance number for ${r.no}, ${partLabel(parts, i)}`}
                    className="w-20"
                    value={e.partNcr?.[i] ?? ""}
                    placeholder={e.ncr?.trim() || "NCR no."}
                    title={
                      e.ncr?.trim()
                        ? `Blank uses the row's number, ${e.ncr.trim()}`
                        : "This part's nonconformance number"
                    }
                    maxLength={MAX_FIELD_LENGTH}
                    disabled={!editable || na}
                    onChange={(ev) => {
                      const ncrs = Array.from(
                        { length: partCount(parts) },
                        (_, k) => e.partNcr?.[k] ?? "",
                      );
                      ncrs[i] = ev.target.value;
                      onChange({ partNcr: ncrs });
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        ) : (
          text("result", MAX_RESULT_LENGTH, "w-32")
        )}
      </td>
      <td className="p-1">{text("tooling", MAX_FIELD_LENGTH, "w-24")}</td>
      <td className="p-1">
        {text("ncr", MAX_FIELD_LENGTH, "w-20")}
        {partCount(parts) > 1 && (
          <div className="text-xs text-stone-500">every part without its own</div>
        )}
      </td>
      <td className="p-1">
        <Badge tone={TONE[r.verdict]}>{r.verdict}</Badge>
        {r.reason && r.verdict !== "n/a" && (
          <div className="text-xs text-stone-600">{r.reason}</div>
        )}
      </td>
    </tr>
  );
}

/** "A to D by 1 to 8": a grid's letters and numbers as the border prints them, lowest first. */
function gridSpan(g: ZoneGrid): string {
  const ends = (labels: string[], num: boolean) => {
    const sorted = [...labels].sort((a, b) => (num ? Number(a) - Number(b) : a.localeCompare(b)));
    return `${sorted[0]} to ${sorted.at(-1)}`;
  };
  return `${ends(g.rows.labels, false)} by ${ends(g.cols.labels, true)}`;
}

/**
 * For a PDF whose text gives no zones because its border's letters and numbers are drawn as lines
 * (CAD exports often outline the border font): reads just the border by OCR in the browser, one
 * mark at a time, as a scan's border is read. The grid is saved with the sheet, and the rows' zones
 * then come from it, in the Zone column's fill, Form 3 and the zone-placed balloons.
 */
function BorderReader({
  url,
  unread,
  read,
  onRead,
}: {
  url: string;
  unread: number[];
  read: number[];
  onRead: (grids: Record<string, ZoneGrid>) => void;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [result, setResult] = useState<string[] | null>(null);
  if (unread.length === 0 && read.length === 0) return null;
  const run = async () => {
    setError(null);
    setResult(null);
    setStatus("Loading the OCR engine (about 7 MB, once)…");
    try {
      const { readBorders } = await import("../lib/ocr");
      const reads = await readBorders(url, unread.length ? unread : read, (i, n) =>
        setStatus(`Reading the border of sheet ${i} of ${n}… (in your browser)`),
      );
      const found: Record<string, ZoneGrid> = {};
      const lines: string[] = [];
      for (const r of reads) {
        if (r.grid) {
          found[String(r.page)] = r.grid;
          lines.push(`Sheet ${r.page + 1}: zones ${gridSpan(r.grid)}.`);
        } else lines.push(`Sheet ${r.page + 1}: no zone letters and numbers read on its border.`);
      }
      setResult(lines);
      if (Object.keys(found).length > 0) onRead(found);
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setStatus(null);
    }
  };
  const found = result?.some((l) => l.includes(": zones "));
  return (
    <div className="mt-3 border-t border-stone-200 pt-3 text-sm" data-testid="fai-border-reader">
      {unread.length > 0 ? (
        <p className="mb-2 text-stone-600">
          No zone letters and numbers were found in this drawing&apos;s text
          {unread.length > 1 ? ` on ${unread.length} sheets` : ""}. If its border has them drawn as
          lines (CAD programs often export the border&apos;s lettering that way), read the border in
          your browser (the drawing is not sent anywhere) and each row&apos;s Zone is filled from
          where its callout is once you save.
        </p>
      ) : (
        <p className="mb-2 text-stone-600" data-testid="fai-border-saved">
          The zones on {read.length > 1 ? `${read.length} sheets` : "this drawing"} come from its
          border as read in the browser. Check them against the drawing.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          onClick={run}
          disabled={status !== null}
          data-testid="fai-border-read"
        >
          {unread.length > 0 ? "Read the border's zones" : "Read the border again"}
        </Button>
        {status && <span className="text-stone-700">{status}</span>}
        <ErrorText error={error} />
      </div>
      {result && (
        <ul className="mt-2 text-stone-700" data-testid="fai-border-result">
          {result.map((l) => (
            <li key={l}>{l}</li>
          ))}
          {found && (
            <li className="text-sky-800">
              Save results to apply it: the rows&apos; zones are then offered under &quot;Fill zones
              from the drawing&apos;s border&quot;.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/**
 * Reads a scanned drawing's text by OCR in the browser and proposes its characteristics as added
 * rows, each with its balloon spot where its words are (shared/fai-ocr.ts). Nothing is added until
 * the inspector picks the rows; unsure reads are marked to be checked first.
 */
function ScanReader({
  url,
  taken,
  room,
  onAdd,
}: {
  url: string;
  taken: string[];
  room: number;
  onAdd: (rows: OcrDraft["rows"]) => void;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [read, setRead] = useState<(OcrDraft & { sheets: number }) | null>(null);
  const [skip, setSkip] = useState<Set<number>>(new Set());
  const [angled, setAngled] = useState(false);
  const busy = status !== null;
  const run = async () => {
    setError(null);
    setRead(null);
    setStatus("Loading the OCR engine (about 7 MB, once)…");
    try {
      const { readScan } = await import("../lib/ocr");
      const { pages, sheets } = await readScan(
        url,
        (i, n, angle) =>
          setStatus(
            angle === undefined
              ? `Reading sheet ${i} of ${n}… (a few seconds a sheet, in your browser)`
              : `Reading sheet ${i} of ${n} turned ${Math.abs(angle)}° ${angle > 0 ? "clockwise" : "anticlockwise"}…`,
          ),
        { angled },
      );
      setRead({ ...draftFromOcr(pages, taken, room, sheets), sheets });
      setSkip(new Set());
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setStatus(null);
    }
  };
  const picked = read ? read.rows.filter((_, i) => !skip.has(i)) : [];
  const fmt = (n: number | null) => (n === null ? "" : String(n));
  return (
    <Card title="Read the scan's text (OCR)">
      <p className="mb-2 text-sm text-stone-600">
        Reads the printed text on this scan in your browser (the drawing is not sent anywhere) and
        lists the dimensions, tolerances, notes and material lines it finds, each with its balloon
        on its callout. OCR misreads small print, so check every row against the drawing; rows with
        a character the reader was unsure of are marked. Each sheet is read three times, upright and
        turned each way, so text running up or down the sheet is read too; dimensions drawn without
        text still need adding by hand. Text along a sloped edge (an aligned dimension) is read when
        you tick "Also read text at an angle". Where the sheet has a zoned border, its letters and
        numbers are read too and each row's Zone is filled from where its callout is.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={run} disabled={busy} data-testid="fai-ocr-read">
          {read ? "Read again" : "Read the scan"}
        </Button>
        <label className="flex items-center gap-1.5 text-sm text-stone-700">
          <input
            type="checkbox"
            checked={angled}
            disabled={busy}
            onChange={(e) => setAngled(e.target.checked)}
            data-testid="fai-ocr-angled"
          />
          Also read text at an angle (ten more reads a sheet, slower)
        </label>
        {status && <span className="text-sm text-stone-700">{status}</span>}
        <ErrorText error={error} />
      </div>
      {read && (
        <div className="mt-3" data-testid="fai-ocr-result">
          {read.words === 0 ? (
            <p className="text-sm text-amber-800">
              No text was read from the scan (a faint or very low-resolution scan, or a sheet with
              no printed text). Add the rows by hand below.
            </p>
          ) : read.rows.length === 0 ? (
            <p className="text-sm text-amber-800">
              {read.words} words were read, but none read as a characteristic that is not already
              listed. Add the rest by hand below.
            </p>
          ) : (
            <>
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-stone-500">
                  <tr>
                    <th className="p-1">Add</th>
                    <th className="p-1">Requirement, as read</th>
                    <th className="p-1">Limits</th>
                    <th className="p-1">Balloon</th>
                  </tr>
                </thead>
                <tbody>
                  {read.rows.map((r, i) => (
                    <tr
                      // biome-ignore lint/suspicious/noArrayIndexKey: rows are a fixed list
                      key={i}
                      className={`border-t border-stone-200 ${r.unsure ? "bg-amber-50" : ""}`}
                    >
                      <td className="p-1">
                        <input
                          type="checkbox"
                          aria-label={`Add ${r.row.requirement}`}
                          checked={!skip.has(i)}
                          onChange={(e) =>
                            setSkip((k) => {
                              const next = new Set(k);
                              if (e.target.checked) next.delete(i);
                              else next.add(i);
                              return next;
                            })
                          }
                        />
                      </td>
                      <td className="p-1">
                        {r.row.requirement}
                        {r.unsure && (
                          <span className="ml-1 text-xs text-amber-800">
                            (unsure read: check the figures)
                          </span>
                        )}
                      </td>
                      <td className="p-1 whitespace-nowrap">
                        {r.row.record === "value"
                          ? `${fmt(r.row.lower)} to ${fmt(r.row.upper)} ${r.row.unit ?? ""}`
                          : "accept / reject"}
                      </td>
                      <td className="p-1 text-xs text-stone-600">
                        {r.at ? `on its callout, sheet ${r.at.page + 1}` : "click it after adding"}
                        {r.zone && <span data-testid="fai-ocr-zone">, zone {r.zone}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {read.fixed.length > 0 && (
                <p className="mt-1 text-sm text-amber-800" data-testid="fai-ocr-fixed">
                  Read as {read.fixed.join("; ")} (common OCR misreads of the diameter and
                  plus-minus signs): those rows are marked unsure.
                </p>
              )}
              {read.general.map((g) => (
                <p key={g} className="mt-1 text-sm text-stone-700">
                  General tolerance read (shown, not applied to any row): {g}
                </p>
              ))}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Button
                  disabled={picked.length === 0}
                  onClick={() => {
                    onAdd(picked);
                    setRead(null);
                  }}
                  data-testid="fai-ocr-add"
                >
                  Add {picked.length} row{picked.length === 1 ? "" : "s"}
                </Button>
                <span className="text-xs text-stone-500">
                  Added rows are yours to edit or remove; save to keep them.
                </span>
              </div>
            </>
          )}
          {read.truncated && (
            <p className="mt-1 text-sm text-amber-800">
              More rows were read than the sheet has room for; only the first are listed.
            </p>
          )}
          {read.sheets > MAX_OCR_SHEETS && (
            <p className="mt-1 text-sm text-amber-800">
              Only the first {MAX_OCR_SHEETS} of {read.sheets} sheets were read.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function AddRow({ onAdd }: { onAdd: (a: FaiAddedRow) => void }) {
  const [requirement, setRequirement] = useState("");
  const [lower, setLower] = useState("");
  const [upper, setUpper] = useState("");
  const [unit, setUnit] = useState("in");
  const [record, setRecord] = useState<"value" | "accept/reject">("value");
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const lo = num(lower);
  const hi = num(upper);
  const bad =
    !requirement.trim() ||
    (lo !== null && !Number.isFinite(lo)) ||
    (hi !== null && !Number.isFinite(hi)) ||
    (lo !== null && hi !== null && lo > hi) ||
    (record === "value" && lo === null && hi === null);
  return (
    <Card title="Add a characteristic the list missed">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Requirement, as on the drawing">
          <Input
            value={requirement}
            maxLength={MAX_REQUIREMENT_LENGTH}
            placeholder="[2.000] BASIC, POSITION ⌀.010 A B"
            onChange={(e) => setRequirement(e.target.value)}
          />
        </Field>
        <Field label="Checked as">
          <Select
            value={record}
            onChange={(e) => setRecord(e.target.value as "value" | "accept/reject")}
          >
            <option value="value">measured value</option>
            <option value="accept/reject">accept / reject</option>
          </Select>
        </Field>
        {record === "value" && (
          <>
            <Field label="Lower limit">
              <Input inputMode="decimal" value={lower} onChange={(e) => setLower(e.target.value)} />
            </Field>
            <Field label="Upper limit">
              <Input inputMode="decimal" value={upper} onChange={(e) => setUpper(e.target.value)} />
            </Field>
            <Field label="Unit">
              <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
                <option value="in">in</option>
                <option value="mm">mm</option>
                <option value="°">°</option>
                <option value="µin">µin</option>
                <option value="µm">µm</option>
              </Select>
            </Field>
          </>
        )}
        <Button
          variant="secondary"
          disabled={bad}
          onClick={() => {
            onAdd({
              requirement: requirement.trim(),
              lower: record === "value" ? lo : null,
              upper: record === "value" ? hi : null,
              unit: record === "value" ? unit : null,
              record,
            });
            setRequirement("");
            setLower("");
            setUpper("");
          }}
        >
          Add row
        </Button>
      </div>
      <p className="mt-1 text-xs text-stone-500">
        A measured row needs at least one limit (a maximum alone is fine). Added rows are numbered
        after the drafted ones; save to keep them. Type the requirement as the drawing writes it
        (spaces and capitals do not matter): where that text is found on the drawing, the row gets
        its balloon on the ballooned drawing and its zone from the border. Where it is not (a
        dimension drawn as lines), use &ldquo;place on drawing&rdquo; on the row and click the
        feature, or type the row&apos;s zone, such as C4 or SH2 C4: on a drawing whose border has
        zone letters and numbers, the balloon goes in that zone. Save to keep either.
      </p>
    </Card>
  );
}
