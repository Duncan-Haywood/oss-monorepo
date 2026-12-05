// The RFQ page's "Controlled data" card: CUI and export-control markings the shop should not have
// uploaded (with a button to remove each marked file or the email text), and the DFARS/CMMC
// flow-downs to check before quoting. src/shared/controlled-data.ts reads the text.
import type { RfqDetailDto } from "@shared/api";
import { type ControlledMark, stopSources } from "@shared/controlled-data";
import { useMutation } from "@tanstack/react-query";
import { api, orgApi } from "../lib/api";
import { Button, Card, ErrorText } from "./ui";

/** The free guide on CMMC levels, where a shop can read what a flow-down asks of it. */
const CMMC_GUIDE = "https://marisstella.app/machine-shop-guides/cmmc-level-1-vs-level-2.html";
/** Our CMMC workspace (a separate product, free Level 1 plan; jobshop-site's CMMC_SITE_URL). */
const CMMC_SITE = "https://marisstella.app/cmmc/";

function MarkRow({ m }: { m: ControlledMark }) {
  return (
    <li className="mb-2">
      <span className="font-medium">{m.label}</span>
      <span className="text-stone-500">
        {" "}
        in {m.source.name}
        {m.count > 1 ? ` (${m.count}×)` : ""}
      </span>
      <div className="font-mono text-xs text-stone-600">“{m.excerpt}”</div>
      <div className="text-stone-700">{m.why}</div>
    </li>
  );
}

export function ControlledData({
  orgId,
  rfq,
  editable,
  onSaved,
}: {
  orgId: string;
  rfq: RfqDetailDto;
  editable: boolean;
  onSaved: (d: RfqDetailDto) => void;
}) {
  const remove = useMutation({
    mutationFn: (src: ControlledMark["source"]) =>
      api<RfqDetailDto>(
        orgApi(
          orgId,
          src.kind === "file" ? `/rfqs/${rfq.id}/files/${src.fileId}` : `/rfqs/${rfq.id}/body-text`,
        ),
        { method: "DELETE" },
      ),
    onSuccess: onSaved,
  });
  const marks = rfq.controlled;
  if (marks.length === 0) return null;
  const stops = marks.filter((m) => m.severity === "stop");
  const checks = marks.filter((m) => m.severity === "check");
  // The subject is never removed (it names the RFQ); its marks are listed for the estimator to edit.
  const removable = stopSources(marks).filter((s) => s.kind !== "subject");
  return (
    <Card
      title="Controlled data"
      className={stops.length > 0 ? "border-red-300 bg-red-50" : "border-amber-300"}
    >
      {stops.length > 0 && (
        <>
          <p className="mb-2 text-sm text-red-900">
            This RFQ looks like it carries CUI or export-controlled technical data. JobShop Quote is
            not set up for it, and our Terms ask that it not be uploaded: keep it in your own
            controlled system and remove it here. It is not sent to the AI reader; “Extract” reads
            it by rules only. A marking is a reason to look, not a ruling: you and your customer
            decide what is controlled.
          </p>
          <ul className="mb-2 text-sm">
            {stops.map((m) => (
              <MarkRow key={`${m.rule}:${m.source.kind}:${m.source.fileId ?? ""}`} m={m} />
            ))}
          </ul>
          {editable && removable.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {removable.map((s) => (
                <Button
                  key={`${s.kind}:${s.fileId ?? ""}`}
                  variant="danger"
                  disabled={remove.isPending}
                  onClick={() => {
                    const what = s.kind === "file" ? `the file ${s.name}` : "the email text";
                    if (window.confirm(`Remove ${what} from this RFQ? This cannot be undone.`)) {
                      remove.mutate(s);
                    }
                  }}
                >
                  Remove {s.kind === "file" ? s.name : "email text"}
                </Button>
              ))}
            </div>
          )}
          <ErrorText error={remove.error} />
        </>
      )}
      {checks.length > 0 && (
        <>
          <p className="mb-2 text-sm text-amber-900">
            {stops.length > 0 ? "Also check before quoting:" : "Check before quoting:"}
          </p>
          <ul className="mb-2 text-sm">
            {checks.map((m) => (
              <MarkRow key={`${m.rule}:${m.source.kind}:${m.source.fileId ?? ""}`} m={m} />
            ))}
          </ul>
          {checks.some((m) => m.kind === "dod-clause") && (
            <p className="text-sm text-stone-700">
              What CMMC levels ask of a shop:{" "}
              <a
                className="text-sky-800 underline"
                href={CMMC_GUIDE}
                target="_blank"
                rel="noopener"
              >
                CMMC Level 1 vs Level 2
              </a>{" "}
              (our free guide). For the SSP, POA&M and SPRS score, our separate{" "}
              <a className="text-sky-800 underline" href={CMMC_SITE} target="_blank" rel="noopener">
                CMMC workspace
              </a>{" "}
              has a free Level 1 plan; it does not certify anyone. Not legal advice.
            </p>
          )}
        </>
      )}
    </Card>
  );
}
