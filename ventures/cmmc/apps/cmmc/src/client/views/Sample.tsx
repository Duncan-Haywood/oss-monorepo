// The sample workspace on the client: the offer on the Create-your-organization card and the banner
// above every tab of the sample (src/shared/sample-workspace.ts has the data).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { btnCls, btnGhostCls, ErrorText } from "../ui";

/** "Open the sample shop": creates the sample organization, then hands its id back. */
export function SampleOffer({ onOpened }: { onOpened?: (orgId: string) => void }) {
  const qc = useQueryClient();
  const sample = useMutation({
    mutationFn: () =>
      api<{ orgId: string }>("/api/me/sample-workspace", { method: "POST", json: {} }),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ["me"] });
      onOpened?.(res.orgId);
    },
  });
  return (
    <div className="mt-4 border-t border-stone-200 pt-4 text-sm text-stone-700">
      <p>
        Not ready to type in your own shop? Look around a sample machine shop first: its Level 1
        requirements, notes and SSP are filled in with made-up data. It is a separate workspace you
        can remove at any time.
      </p>
      <ErrorText error={sample.error} />
      <button
        type="button"
        className={`${btnGhostCls} mt-2`}
        disabled={sample.isPending}
        onClick={() => sample.mutate()}
      >
        Open the sample shop
      </button>
    </div>
  );
}

/** Above every tab of the sample workspace: what it is, and the way out. */
export function SampleBanner({
  orgId,
  isOwner,
  onCreate,
  onRemoved,
}: {
  orgId: string;
  isOwner: boolean;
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
        <strong>Sample workspace.</strong> A made-up 18-person machine shop preparing for Level 1,
        so you can see the dashboard, requirement pages and SSP filled in. Change anything; nothing
        here is yours or is checked. Its SSP says it is sample data.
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
