// Answers to a prime's CMMC supplier questionnaire (src/shared/customer-answers.ts), read from the
// org's own records. Reads only; every member may see them, like the tabs they come from.
import { scoreLevel2 } from "@shared/controls";
import { type CustomerAnswers, customerAnswers } from "@shared/customer-answers";
import { eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { organization } from "../../db/schema";
import { listAffirmations, todayIn } from "../affirmations";
import { recordsFor, statesFrom } from "../controls";
import { getPlan } from "../incident-response";
import { getProfile } from "../orgs";
import { listPoam } from "../poam";
import { listProviders } from "../service-providers";
import { listSuppliers } from "../suppliers";

export async function customerAnswersFor(
  ctx: AppContext,
  orgId: string,
): Promise<CustomerAnswers & { orgName: string }> {
  const [org, profile, affirmations, records, poam, providers, suppliers, plan] = await Promise.all(
    [
      ctx.db
        .select({ name: organization.name })
        .from(organization)
        .where(eq(organization.id, orgId))
        .get(),
      getProfile(ctx, orgId),
      listAffirmations(ctx, orgId),
      recordsFor(ctx, orgId),
      listPoam(ctx, orgId),
      listProviders(ctx, orgId),
      listSuppliers(ctx, orgId),
      getPlan(ctx, orgId),
    ],
  );
  const score = scoreLevel2(statesFrom(records));
  const orgName = profile.legalName.trim() || org?.name || "";
  const out = customerAnswers({
    today: todayIn(ctx),
    orgName: org?.name ?? "",
    legalName: profile.legalName,
    cageCode: profile.cageCode,
    targetLevel: profile.targetLevel === 1 ? 1 : 2,
    affirmations: affirmations.items,
    workspaceScore: score.score,
    sspImplemented: score.sspImplemented,
    poam: poam.map((p) => ({ status: p.status, scheduledCompletion: p.scheduledCompletion })),
    providers: providers.map((p) => ({
      name: p.name,
      data: p.data,
      isCsp: p.isCsp,
      fedrampBasis: p.fedrampBasis,
    })),
    suppliers,
    incidentPlan: plan,
  });
  return { ...out, orgName };
}
