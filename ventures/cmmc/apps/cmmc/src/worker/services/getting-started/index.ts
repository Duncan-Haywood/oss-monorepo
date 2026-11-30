// Reads the getting-started checklist (src/shared/getting-started.ts) from the org's own records.

import { CONTROLS } from "@shared/controls";
import {
  type GettingStartedInput,
  type GettingStartedResponse,
  gettingStarted,
} from "@shared/getting-started";
import { and, count, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { affirmation, asset, evidence, invitation, member } from "../../db/schema";
import { orgPlan } from "../billing";
import { recordsFor } from "../controls";
import { getProfile } from "../orgs";

export async function gettingStartedFor(
  ctx: AppContext,
  orgId: string,
): Promise<GettingStartedResponse> {
  return gettingStarted(await gettingStartedInput(ctx, orgId));
}

/** The checklist's inputs, read from the org's records (the reminder emails need the counts too). */
export async function gettingStartedInput(
  ctx: AppContext,
  orgId: string,
): Promise<GettingStartedInput> {
  const [profile, { plan }, records] = await Promise.all([
    getProfile(ctx, orgId),
    orgPlan(ctx, orgId),
    recordsFor(ctx, orgId),
  ]);
  // A plan that can't record Level 2 gets the Level 1 list: every step on it can be done.
  const level: 1 | 2 = profile.targetLevel === 1 || !plan.level2 ? 1 : 2;
  const n = (q: Promise<{ n: number } | undefined>) => q.then((r) => r?.n ?? 0);
  const [evidenceFiles, assets, members, invites, affirmed] = await Promise.all([
    n(ctx.db.select({ n: count() }).from(evidence).where(eq(evidence.orgId, orgId)).get()),
    n(ctx.db.select({ n: count() }).from(asset).where(eq(asset.orgId, orgId)).get()),
    n(ctx.db.select({ n: count() }).from(member).where(eq(member.organizationId, orgId)).get()),
    n(
      ctx.db
        .select({ n: count() })
        .from(invitation)
        .where(and(eq(invitation.organizationId, orgId), eq(invitation.status, "pending")))
        .get(),
    ),
    n(
      ctx.db
        .select({ n: count() })
        .from(affirmation)
        .where(and(eq(affirmation.orgId, orgId), eq(affirmation.level, level)))
        .get(),
    ),
  ]);
  const ids = new Set(CONTROLS[level].map((c) => c.id));
  const assessed = records.filter(
    (r) => ids.has(r.controlId) && r.status !== "not_assessed",
  ).length;
  return {
    level,
    profile,
    assessed,
    total: ids.size,
    evidenceFiles,
    assets,
    teammates: Math.max(0, members - 1) + invites,
    maxMembers: plan.maxMembers,
    affirmed: affirmed > 0,
  };
}
