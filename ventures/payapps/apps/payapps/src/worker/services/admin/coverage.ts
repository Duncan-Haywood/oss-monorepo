// Which states the jobs name, per rule set, and whether PayApps' rules cover them, for the owner's
// metrics. The ROADMAP holds a dozen state items that wait "if contractors ask" (bond claims in the
// twelve states without rules, more lien deadline states, more retainage caps); this is where that
// ask is counted, from the jobs themselves. Cross-tenant, so it selects ids, the two-letter state,
// the public-owner kind and plan status only: no names, amounts or any other tenant content. The
// sample job never counts, as on the getting-started checklist.
import type { Coverage, CoverageRow } from "@admin-metrics";
import { LIEN_DEADLINE_STATES } from "@shared/lien-deadline";
import { catalog } from "@shared/plans";
import { RETAINAGE_CAP_STATES, STATE_BOND_STATES } from "@shared/public-jobs";
import { eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { projects, subscriptions } from "../../db/schema";

const NONE = "(none)";

export interface CoverageJob {
  orgId: string;
  lienState: string | null;
  publicOwner: string | null;
}

const lien = new Set<string>(LIEN_DEADLINE_STATES);
const bond = new Set<string>(STATE_BOND_STATES);
const caps = new Set<string>(RETAINAGE_CAP_STATES);

/**
 * The rule sets a job falls under, by the job page's own split (lien-deadline.tsx): a private job
 * gets a lien deadline; a state or local public job gets the state's bond claim steps and its
 * retainage cap; a federal job gets the Miller Act, which covers every state, so it is not counted.
 */
function areas(job: CoverageJob): { area: string; covered: (state: string) => boolean }[] {
  if (job.publicOwner === "federal") return [];
  if (job.publicOwner === "state_local")
    return [
      { area: "bond-claim", covered: (s) => bond.has(s) },
      { area: "retainage-cap", covered: (s) => caps.has(s) },
    ];
  return [{ area: "lien-deadline", covered: (s) => lien.has(s) }];
}

/** Counted from plain rows, so the unit test can feed it without a database. */
export function coverageRows(jobs: CoverageJob[], paying: Set<string>): CoverageRow[] {
  const rows = new Map<string, CoverageRow & { orgSet: Set<string> }>();
  for (const job of jobs) {
    const code = job.lienState?.trim().toUpperCase() || NONE;
    // The PATCH route takes two letters; anything else reads as not set rather than as a state.
    const state = /^[A-Z]{2}$/.test(code) ? code : NONE;
    for (const { area, covered } of areas(job)) {
      const key = `${area}\u0000${state}`;
      const row = rows.get(key) ?? {
        area,
        state,
        covered: state !== NONE && covered(state),
        records: 0,
        orgs: 0,
        paying: 0,
        orgSet: new Set<string>(),
      };
      row.records++;
      if (!row.orgSet.has(job.orgId)) {
        row.orgSet.add(job.orgId);
        row.orgs++;
        if (paying.has(job.orgId)) row.paying++;
      }
      rows.set(key, row);
    }
  }
  return [...rows.values()]
    .map(({ orgSet: _, ...r }) => r)
    .sort(
      (a, b) =>
        Number(a.covered) - Number(b.covered) ||
        Number(a.state === NONE) - Number(b.state === NONE) ||
        b.paying - a.paying ||
        b.orgs - a.orgs ||
        b.records - a.records ||
        a.area.localeCompare(b.area) ||
        a.state.localeCompare(b.state),
    );
}

export async function stateCoverage(ctx: AppContext): Promise<Coverage> {
  const { db } = ctx;
  const [jobs, subs] = await Promise.all([
    db
      .select({
        orgId: projects.orgId,
        lienState: projects.lienState,
        publicOwner: projects.publicOwner,
      })
      .from(projects)
      .where(eq(projects.isSample, false))
      .all(),
    db
      .select({
        orgId: subscriptions.orgId,
        planKey: subscriptions.planKey,
        status: subscriptions.status,
      })
      .from(subscriptions)
      .all(),
  ]);
  const paying = new Set(
    subs
      .filter(
        (s) =>
          (s.status === "active" || s.status === "past_due") && catalog.isPurchasable(s.planKey),
      )
      .map((s) => s.orgId),
  );
  return {
    definition:
      "Record: a job (not the sample), active or closed. Area: lien-deadline for a private job, " +
      "bond-claim and retainage-cap for a state or local public job (a federal job is under the " +
      "Miller Act everywhere and is not counted). State: the job's two-letter lien state; (none) " +
      "when it is not entered. Covered: PayApps has that state's rules for the area " +
      `(lien deadlines ${lien.size}, bond claims ${bond.size}, retainage caps ${caps.size}). ` +
      "Paying: the company is on a paid plan now. An uncovered row with companies on it is a " +
      "contractor asking for that state.",
    rows: coverageRows(jobs, paying),
  };
}
