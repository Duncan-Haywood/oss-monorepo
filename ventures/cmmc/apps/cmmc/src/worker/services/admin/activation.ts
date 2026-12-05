// The getting-started checklist counted across organizations, and the sample workspace counted across
// accounts, for the owner's metrics (GET /api/admin/metrics): where new shops stop, and whether looking
// at the sample comes before a real organization. Cross-tenant, so it selects ids, creation times,
// counts and yes/no answers only: no names, statements, file names or anything else a shop typed (the
// profile's three text fields are tested for "filled" inside SQL and never leave the database). Each
// step is decided by the shop's own checklist rules (src/shared/getting-started.ts), from the same
// counts GET /api/orgs/:orgId/getting-started reads one org at a time. Sample organizations are left out
// of the funnel.
import {
  type ActivationFunnel,
  type ActivationStepDef,
  activationCohorts,
  type OrgActivation,
  type SampleWorkspaceFunnel,
} from "@admin-metrics";
import { CONTROLS } from "@shared/controls";
import { type GettingStartedInput, gettingStartedSteps } from "@shared/getting-started";
import { type AnyColumn, and, count, eq, ne, not, sql } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  affirmation,
  asset,
  controlRecord,
  evidence,
  invitation,
  member,
  organization,
  orgProfile,
  sampleOpening,
  subscriptions,
} from "../../db/schema";
import { planFor } from "../billing";
import { notSampleOrg } from "../orgs/sample";

/** Short labels for the console, in the checklist's order. */
const STEPS: readonly ActivationStepDef[] = [
  { key: "profile", label: "Described the company and system", optional: false },
  { key: "assess", label: "Assessed every requirement at its level", optional: false },
  { key: "evidence", label: "Attached an evidence file", optional: false },
  // Only on the checklist of an org working to Level 2 on a plan that records it.
  { key: "assets", label: "Listed assets in scope (Level 2 only)", optional: true },
  // Only on the checklist of a plan with more than one seat.
  { key: "team", label: "Added a colleague (multi-seat plans only)", optional: true },
  { key: "affirm", label: "Recorded the SPRS affirmation", optional: false },
];

export const ACTIVATION_DEFINITION =
  "A company is one organization (sample workspaces left out). Each step is done exactly as the organization's own getting-started checklist decides, from its records. Assets and colleague are optional here because they appear only on some checklists (Level 2 on a paid plan; plans with more than one seat). Stalled = the first required step not yet done.";

export const SAMPLE_DEFINITION =
  'Counted by account, from the time each account first opened the sample (kept after the sample is removed; samples opened before 2026-11-30 dated by their creation). "Real organization" = membership in any organization that is not a sample, compared by the membership\'s creation time.';

/** Text that is not empty after trimming whitespace, decided in SQL so the text is never selected. */
const filled = (col: AnyColumn) =>
  sql<number>`length(trim(${col}, char(9, 10, 13, 32))) > 0`.mapWith(Number);

export async function activationFunnel(
  ctx: AppContext,
  since: Date,
  windowDays: number,
): Promise<ActivationFunnel> {
  const { db } = ctx;
  const now = ctx.now();
  const perOrg = <T extends { orgId: string }>(rows: T[]) => new Map(rows.map((r) => [r.orgId, r]));
  const [orgs, profiles, subs, assessed, files, assets, members, invites, affirmed] =
    await Promise.all([
      db
        .select({ id: organization.id, createdAt: organization.createdAt })
        .from(organization)
        .where(notSampleOrg())
        .all(),
      db
        .select({
          orgId: orgProfile.orgId,
          targetLevel: orgProfile.targetLevel,
          legalName: filled(orgProfile.legalName),
          systemName: filled(orgProfile.systemName),
          systemDescription: filled(orgProfile.systemDescription),
        })
        .from(orgProfile)
        .all(),
      db.select().from(subscriptions).all(),
      // Assessed records per level, told apart by the id's level marker ("AC.L1-b.1.i", "AC.L2-3.1.1").
      db
        .select({
          orgId: controlRecord.orgId,
          l1: sql<number>`sum(case when ${controlRecord.controlId} like '%.L1-%' then 1 else 0 end)`.mapWith(
            Number,
          ),
          l2: sql<number>`sum(case when ${controlRecord.controlId} like '%.L2-%' then 1 else 0 end)`.mapWith(
            Number,
          ),
        })
        .from(controlRecord)
        .where(ne(controlRecord.status, "not_assessed"))
        .groupBy(controlRecord.orgId)
        .all(),
      db.select({ orgId: evidence.orgId, n: count() }).from(evidence).groupBy(evidence.orgId).all(),
      db.select({ orgId: asset.orgId, n: count() }).from(asset).groupBy(asset.orgId).all(),
      db
        .select({ orgId: member.organizationId, n: count() })
        .from(member)
        .groupBy(member.organizationId)
        .all(),
      db
        .select({ orgId: invitation.organizationId, n: count() })
        .from(invitation)
        .where(eq(invitation.status, "pending"))
        .groupBy(invitation.organizationId)
        .all(),
      db
        .select({ orgId: affirmation.orgId, level: affirmation.level, n: count() })
        .from(affirmation)
        .groupBy(affirmation.orgId, affirmation.level)
        .all(),
    ]);

  const profileOf = perOrg(profiles);
  const subOf = perOrg(subs);
  const assessedOf = perOrg(assessed);
  const filesOf = perOrg(files);
  const assetsOf = perOrg(assets);
  const membersOf = perOrg(members);
  const invitesOf = perOrg(invites);
  const affirmedAt = new Set(affirmed.map((a) => `${a.orgId}:${a.level}`));

  const rows: OrgActivation[] = orgs.map((o) => {
    const p = profileOf.get(o.id);
    const { plan } = planFor(subOf.get(o.id) ?? null, now);
    // As gettingStartedFor: a plan that can't record Level 2 gets the Level 1 list. An org with no
    // profile row yet gets the column default (Level 2) when it first opens, so read it the same way.
    const level: 1 | 2 = (p?.targetLevel ?? 2) === 1 || !plan.level2 ? 1 : 2;
    const a = assessedOf.get(o.id);
    const input: GettingStartedInput = {
      level,
      // Only "filled or not" is known here; the checklist reads nothing else from these fields.
      profile: {
        legalName: p?.legalName ? "x" : "",
        systemName: p?.systemName ? "x" : "",
        systemDescription: p?.systemDescription ? "x" : "",
      },
      assessed: (level === 1 ? a?.l1 : a?.l2) ?? 0,
      total: CONTROLS[level].length,
      evidenceFiles: filesOf.get(o.id)?.n ?? 0,
      assets: assetsOf.get(o.id)?.n ?? 0,
      teammates: Math.max(0, (membersOf.get(o.id)?.n ?? 0) - 1) + (invitesOf.get(o.id)?.n ?? 0),
      maxMembers: plan.maxMembers,
      affirmed: affirmedAt.has(`${o.id}:${level}`),
    };
    return {
      createdAt: o.createdAt,
      done: Object.fromEntries(gettingStartedSteps(input).map((s) => [s.key, s.done])),
    };
  });
  return {
    definition: ACTIVATION_DEFINITION,
    cohorts: activationCohorts(STEPS, rows, since, windowDays),
  };
}

export async function sampleWorkspaceFunnel(
  ctx: AppContext,
  since: Date,
): Promise<SampleWorkspaceFunnel> {
  const { db } = ctx;
  // Each account's first membership in a real organization (null: none). The organization join sits
  // in the ON clause, so a sample membership leaves organization.id null and is not counted.
  const firstReal = sql<
    number | null
  >`min(case when ${organization.id} is not null then ${member.createdAt} end)`;
  const [openings, ownWithout, stillOpen] = await Promise.all([
    db
      .select({
        openedAt: sampleOpening.openedAt,
        firstReal: firstReal.mapWith((v) => (v == null ? null : Number(v))),
      })
      .from(sampleOpening)
      .leftJoin(member, eq(member.userId, sampleOpening.userId))
      .leftJoin(organization, and(eq(organization.id, member.organizationId), notSampleOrg()))
      .groupBy(sampleOpening.userId)
      .all(),
    db
      .select({ n: sql<number>`count(distinct ${member.userId})`.mapWith(Number) })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .leftJoin(sampleOpening, eq(sampleOpening.userId, member.userId))
      .where(and(notSampleOrg(), sql`${sampleOpening.userId} is null`))
      .get(),
    db.select({ n: count() }).from(organization).where(not(notSampleOrg())).get(),
  ]);
  let after = 0;
  let before = 0;
  let none = 0;
  let inWindow = 0;
  for (const o of openings) {
    const opened = o.openedAt.getTime();
    if (opened >= since.getTime()) inWindow++;
    if (o.firstReal == null) none++;
    else if (o.firstReal > opened) after++;
    else before++;
  }
  return {
    definition: SAMPLE_DEFINITION,
    opened: openings.length,
    openedInWindow: inWindow,
    stillOpen: stillOpen?.n ?? 0,
    ownOrgAfter: after,
    ownOrgBefore: before,
    noOwnOrg: none,
    ownOrgWithoutSample: ownWithout?.n ?? 0,
  };
}
