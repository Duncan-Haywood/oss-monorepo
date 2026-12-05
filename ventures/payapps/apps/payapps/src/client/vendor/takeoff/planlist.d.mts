// Types for the copied planlist.mjs (plain JavaScript): the slice src/client/lib/takeoff-plan.ts reads.
export interface TakeoffRow {
  section: string;
  item: string;
  size: string;
  length: string;
  qty: number;
  unit: string;
  note: string;
  cost?: number;
}
export interface PlanMaterialList {
  ok: boolean;
  errors: string[];
  job: string;
  rows: TakeoffRow[];
  totals: { boards: number; sheets: number; squares: number | null; cost: number | null };
  notes: string[];
  unpriced: string[];
  csv: string;
}
export function materialListFromPlan(
  input: unknown,
  o?: { priced?: boolean; job?: string },
): PlanMaterialList;
