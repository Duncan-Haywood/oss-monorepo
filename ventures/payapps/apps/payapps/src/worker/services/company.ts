// The company's own mailing address and telephone (migration 0121): read by every member, set by
// admins, and filled into the claimant blanks of the state waivers and notices
// (src/shared/company-contact.ts).

import type { UpdateCompanyInput } from "@shared/api/schemas";
import type { CompanyDto } from "@shared/api/types";
import { cleanAddress } from "@shared/company-contact";
import { eq } from "drizzle-orm";
import type { AppContext } from "../context";
import { organization } from "../db/schema";
import { notFound } from "../lib/errors";
import type { Tenant } from "../types";

export async function getCompany(ctx: AppContext, orgId: string): Promise<CompanyDto> {
  const org = await ctx.db
    .select({
      name: organization.name,
      mailingAddress: organization.mailingAddress,
      phone: organization.phone,
    })
    .from(organization)
    .where(eq(organization.id, orgId))
    .get();
  if (!org) throw notFound("Organization");
  return org;
}

export async function updateCompany(
  ctx: AppContext,
  tenant: Tenant,
  input: UpdateCompanyInput,
): Promise<CompanyDto> {
  const set: { mailingAddress?: string | null; phone?: string | null } = {};
  if (input.mailingAddress !== undefined) {
    set.mailingAddress = cleanAddress(input.mailingAddress) || null;
  }
  if (input.phone !== undefined) set.phone = (input.phone ?? "").trim() || null;
  if (Object.keys(set).length > 0) {
    await ctx.db.update(organization).set(set).where(eq(organization.id, tenant.orgId));
    ctx.logger.info("org.company_updated", { orgId: tenant.orgId, fields: Object.keys(set) });
  }
  return getCompany(ctx, tenant.orgId);
}
