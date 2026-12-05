import { coverageRows } from "@worker/services/admin/coverage";
import { describe, expect, it } from "vitest";

describe("state coverage for the owner's metrics", () => {
  it("splits jobs by the job page's rule sets and puts uncovered states with companies first", () => {
    const rows = coverageRows(
      [
        // Georgia public job twice in one paying company, once in another: no bond rules yet.
        { orgId: "o1", lienState: "GA", publicOwner: "state_local" },
        { orgId: "o1", lienState: "ga ", publicOwner: "state_local" },
        { orgId: "o2", lienState: "GA", publicOwner: "state_local" },
        // A private California job: lien deadline covered.
        { orgId: "o2", lienState: "CA", publicOwner: null },
        // Federal: the Miller Act covers every state, so not counted.
        { orgId: "o3", lienState: "WV", publicOwner: "federal" },
        // Not entered, or not two letters: (none).
        { orgId: "o3", lienState: null, publicOwner: null },
        { orgId: "o3", lienState: "Georgia", publicOwner: null },
      ],
      new Set(["o1"]),
    );
    const find = (area: string, state: string) =>
      rows.find((r) => r.area === area && r.state === state);
    expect(find("bond-claim", "GA")).toEqual({
      area: "bond-claim",
      state: "GA",
      covered: false,
      records: 3,
      orgs: 2,
      paying: 1,
    });
    expect(find("lien-deadline", "CA")?.covered).toBe(true);
    expect(find("lien-deadline", "(none)")).toMatchObject({ records: 2, orgs: 1, covered: false });
    expect(rows.some((r) => r.state === "WV")).toBe(false);
    // Uncovered named states first, then uncovered (none), then covered rows.
    expect(rows[0]).toMatchObject({ area: "bond-claim", state: "GA" });
    const firstCovered = rows.findIndex((r) => r.covered);
    expect(rows.slice(firstCovered).every((r) => r.covered)).toBe(true);
    expect(rows[firstCovered - 1]?.state).toBe("(none)");
  });
});
