// The sample workspace on the client: the offer on the Create-your-organization card and the banner
// above every tab of the sample (src/shared/sample-workspace.ts has the data).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { btnCls, btnGhostCls, ErrorText } from "../ui";

/**
 * "Open the sample shop": creates a sample organization, then hands its id back. Level 1 is the
 * free plan's own work; Level 2 shows the SPRS score, SSP and POA&M the Level 2 plan produces.
 * `levels` lists the samples this account does not have yet.
 */
export function SampleOffer({
  levels = [1, 2],
  onOpened,
}: {
  levels?: readonly (1 | 2)[];
  onOpened?: (orgId: string) => void;
}) {
  const qc = useQueryClient();
  const sample = useMutation({
    mutationFn: (level: 1 | 2) =>
      api<{ orgId: string }>("/api/me/sample-workspace", { method: "POST", json: { level } }),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ["me"] });
      onOpened?.(res.orgId);
    },
  });
  if (levels.length === 0) return null;
  return (
    <div className="mt-4 border-t border-stone-200 pt-4 text-sm text-stone-700">
      <p>
        Not ready to type in your own shop? Look around a sample machine shop first, filled in with
        made-up data: at Level 1 its 15 requirements, notes and SSP; at Level 2 all 110
        requirements, its SPRS score, SSP and POA&amp;M, read only unless you have the Level 2 plan.
        Each is a separate workspace you can remove at any time.
      </p>
      <ErrorText error={sample.error} />
      <div className="mt-2 flex flex-wrap gap-2">
        {levels.includes(1) && (
          <button
            type="button"
            className={btnGhostCls}
            disabled={sample.isPending}
            onClick={() => sample.mutate(1)}
          >
            Open the sample shop
          </button>
        )}
        {levels.includes(2) && (
          <button
            type="button"
            className={btnGhostCls}
            disabled={sample.isPending}
            onClick={() => sample.mutate(2)}
          >
            Open the Level 2 sample
          </button>
        )}
      </div>
    </div>
  );
}

/** Above every tab of the sample workspace: what it is, and the way out. */
export function SampleBanner({
  orgId,
  isOwner,
  level = 1,
  readOnlyLevel2 = false,
  onCreate,
  onRemoved,
}: {
  orgId: string;
  isOwner: boolean;
  /** The sample's target level (its profile). */
  level?: 1 | 2;
  /** True when the plan cannot record Level 2, so the pages are read only. */
  readOnlyLevel2?: boolean;
  onCreate: () => void;
  onRemoved: () => void;
}) {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: () => api(`/api/orgs/${orgId}`, { method: "DELETE" }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["me"] });
      onRemoved();
    },
  });
  return (
    <div
      role="note"
      className="rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
    >
      <p>
        {level === 2 ? (
          <>
            <strong>Level 2 sample workspace.</strong> A made-up 18-person machine shop holding CUI
            and preparing for a Level 2 assessment: all 110 requirements recorded, an SPRS score of
            98 with the reduced 3.13.11 deduction, a POA&amp;M, and one 5-point gap that keeps it
            from a Conditional status. Nothing here is yours or is checked. Its SSP says it is
            sample data.
            {readOnlyLevel2 &&
              " It is read only on your plan: recording Level 2 is what the Level 2 plan adds."}
          </>
        ) : (
          <>
            <strong>Sample workspace.</strong> A made-up 18-person machine shop preparing for Level
            1, so you can see the dashboard, requirement pages and SSP filled in. Change anything;
            nothing here is yours or is checked. Its SSP says it is sample data.
          </>
        )}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={btnCls} onClick={onCreate}>
          Create your own organization
        </button>
        {isOwner && (
          <button
            type="button"
            className={btnGhostCls}
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm("Remove the sample workspace and everything in it?"))
                remove.mutate();
            }}
          >
            Remove the sample
          </button>
        )}
      </div>
      <ErrorText error={remove.error} />
    </div>
  );
}
