// The sample workspace (src/shared/sample-workspace.ts): its own organization, one per user, written
// in one batch so it is all or nothing, and removable by its owner (files included). Sample
// organizations are left out of the operator's counts (services/admin/metrics.ts) and cannot buy a
// plan or take colleagues.
import {
  isSampleMetadata,
  SAMPLE_ORG_METADATA,
  SAMPLE_ORG_NAME,
  SAMPLE_PROFILE,
  SAMPLE_RECORDS,
} from "@shared/sample-workspace";
import { and, eq, isNull, like, not, or, type SQL } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  controlRecord,
  evidence,
  member,
  organization,
  orgProfile,
  sampleOpening,
} from "../../db/schema";
import { badRequest, conflict } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";

/** For queries over organizations: true for every organization that is not a sample. */
export const notSampleOrg = (): SQL =>
  or(isNull(organization.metadata), not(like(organization.metadata, '%"sample":true%'))) as SQL;

export async function isSampleOrg(ctx: AppContext, orgId: string): Promise<boolean> {
  const row = await ctx.db
    .select({ metadata: organization.metadata })
    .from(organization)
    .where(eq(organization.id, orgId))
    .get();
  return isSampleMetadata(row?.metadata);
}

/** Refuses an action that makes no sense on made-up data (buying a plan, adding a colleague). */
export async function refuseOnSample(ctx: AppContext, orgId: string, what: string) {
  if (await isSampleOrg(ctx, orgId)) {
    throw badRequest(
      `The sample workspace is made-up data, so it cannot ${what}. Create your own organization first.`,
    );
  }
}

export async function createSampleOrg(ctx: AppContext, userId: string) {
  const mine = await ctx.db
    .select({ id: organization.id, metadata: organization.metadata })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, userId))
    .all();
  if (mine.some((o) => isSampleMetadata(o.metadata))) {
    throw conflict("You already have the sample workspace. Pick it from the organization list.");
  }
  const orgId = newId("org");
  const now = ctx.now();
  await ctx.db.batch([
    ctx.db.insert(organization).values({
      id: orgId,
      name: SAMPLE_ORG_NAME,
      slug: orgId,
      metadata: SAMPLE_ORG_METADATA,
    }),
    ctx.db
      .insert(member)
      .values({ id: newId("mem"), organizationId: orgId, userId, role: "owner" }),
    ctx.db.insert(orgProfile).values({ orgId, ...SAMPLE_PROFILE }),
    // Kept after the sample is removed, so the owner's metrics can say who looked before buying.
    ctx.db.insert(sampleOpening).values({ userId, openedAt: now }).onConflictDoNothing(),
    ...SAMPLE_RECORDS.map((r) =>
      ctx.db.insert(controlRecord).values({
        id: newId("ctl"),
        orgId,
        controlId: r.controlId,
        status: r.status,
        notes: r.notes,
        statement: r.statement,
        statementUpdatedBy: r.statement ? userId : null,
        statementUpdatedAt: r.statement ? now : null,
        ownerUserId: r.status === "not_assessed" ? null : userId,
      }),
    ),
  ]);
  await audit(ctx, {
    orgId,
    actorUserId: userId,
    action: "org.sample.create",
    targetType: "org",
    targetId: orgId,
  });
  return { orgId };
}

/**
 * Deletes the sample organization and everything in it. Only a sample: a real organization has no
 * delete here, so this cannot be pointed at one. Uploaded files go first (they live outside the
 * rows the organization's cascade removes).
 */
export async function removeSampleOrg(ctx: AppContext, orgId: string) {
  if (!(await isSampleOrg(ctx, orgId)))
    throw badRequest("Only the sample workspace can be removed");
  const files = await ctx.db
    .select({ r2Key: evidence.r2Key })
    .from(evidence)
    .where(eq(evidence.orgId, orgId))
    .all();
  for (const f of files) await ctx.files.delete(f.r2Key);
  await ctx.db
    .delete(organization)
    .where(and(eq(organization.id, orgId), like(organization.metadata, '%"sample":true%')));
}
