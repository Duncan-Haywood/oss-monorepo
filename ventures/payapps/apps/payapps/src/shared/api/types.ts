// Response DTOs. Timestamps are ISO strings; money integer cents; percentages basis points.
import type {
  CaNoticeMethod,
  CaNoticeRecipient,
  FlNoticeRecipient,
  FlReturnReason,
  FlServedBasis,
  FlServiceMethod,
  FlTier,
  TxDeliveryMethod,
  TxNoticeKind,
  TxNoticeRecipient,
} from "@lien-waivers";
import type { BudgetSplit } from "../change-order-budget";
import type {
  CloseoutKind,
  CloseoutReadiness,
  CloseoutStatus,
  CloseoutSummary,
  RetainagePosition,
} from "../closeout";
import type { CompanyDocumentKind, CompanyDocumentStatus } from "../company-documents";
import type { CostTypeReport, CostTypeSplit } from "../cost-type-budget";
import type { CrewLine, DailyReportSummary } from "../daily-reports";
import type {
  ChangeOrderStatus,
  GaContractorCopy,
  GaContractorCopyMethod,
  GaCopyMethod,
  MemberRole,
  PayAppStatus,
  PayTermsBasis,
  ShortCloseReason,
  WaiverKind,
  WaiverStatus,
} from "../enums";
import type { Alternates, BidItemTotal, EstimateStatus, EstimateTotals } from "../estimate";
import type { Form1099Sheet } from "../form-1099";
import type { GaWaiverClock } from "../ga-waiver-clock";
import type { ProcoreSsovPlacement } from "../gc-export/procore-placement";
import type { CertificateHolder, InsuranceKind, InsuranceStatus } from "../insurance";
import type { InsuranceRequirement, RequirementCheck } from "../insurance-requirements";
import type { CommitmentKind, CostCategory, JobCostReport } from "../job-cost";
import type { JobEventAction, JobEventData } from "../job-history";
import type { LateInterestMethod, LateInterestPer } from "../late-interest";
import type { LegalStatusDto } from "../legal";
import type { LienDeadlineResult } from "../lien-deadline";
import type { LowerTierPartyKind, LowerTierStatus, LowerTierSummary } from "../lower-tier-waivers";
import type { MillerServiceMethod } from "../miller-log";
import type { Osha301Fields } from "../osha-301";
import type {
  OshaCaseType,
  OshaCoverage,
  OshaDates,
  OshaOutcome,
  OshaPrivacyReason,
  OshaSummary,
} from "../osha-log";
import type { PayAppEventAction, PayAppEventData } from "../pay-app-history";
import type { ComputedApplication, Warning } from "../payapp-math";
import type { PropertyType } from "../property-type";
import type { MillerTier, PublicOwner } from "../public-jobs";
import type { PunchListSummary, PunchSource, PunchStatus } from "../punch-list";
import type { ReleasePlan } from "../retainage-release";
import type { RfiImpact, RfiLogSummary, RfiStatus } from "../rfi";
import type {
  ActivityStatus,
  CrewLookaheadGroup,
  LookaheadWindow,
  ScheduleSummary,
} from "../schedule";
import type { DelayLog } from "../schedule-delays";
import type { SubCertificateGap } from "../sub-certificates";
import type { SubDocumentGap, SubDocumentKind } from "../sub-documents";
import type { SubmittalAction, SubmittalType } from "../submittals";
import type {
  TmEquipmentLine,
  TmLaborLine,
  TmMaterialLine,
  TmPricing,
  TmRateSheet,
  TmRates,
  TmTicketStage,
  TmTicketSummary,
} from "../tm-tickets";
import type { VendorGroup } from "../vendor-spellings";
import type { WaiverToSend } from "../waiver-followup";

export interface MeDto {
  user: { id: string; email: string; name: string };
  memberships: { orgId: string; orgName: string; role: MemberRole }[];
  /** The current policy version and when this user accepted it (null: not yet). */
  legal: LegalStatusDto;
}

/** The company's own details the forms fill in (GET/PATCH /api/orgs/:orgId/company). */
export interface CompanyDto {
  name: string;
  mailingAddress: string | null;
  phone: string | null;
}

export interface MemberDto {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: MemberRole;
}

/** A pending invitation, as the company's admins see it. */
export interface InvitationDto {
  id: string;
  email: string;
  role: MemberRole;
  inviterName: string | null;
  expiresAt: string;
  createdAt: string;
  /** False when the email could not be sent (throttled, no provider): tell the person yourself. */
  emailSent?: boolean;
}

/** An invitation addressed to the signed-in user's verified email. */
export interface MyInvitationDto {
  id: string;
  orgId: string;
  orgName: string;
  role: MemberRole;
  inviterName: string | null;
  expiresAt: string;
}

export interface ProjectDto {
  id: string;
  name: string;
  number: string | null;
  location: string | null;
  gcName: string;
  gcAddress: string | null;
  /** The GC's billing contact (accounts payable), or null when not set. */
  gcBillingName: string | null;
  gcBillingEmail: string | null;
  /** The GC's project manager on the job (change order requests go to them), or null. */
  gcPmName: string | null;
  gcPmEmail: string | null;
  ownerName: string | null;
  architectName: string | null;
  contractDate: string | null;
  originalContractSumCents: number;
  retainagePctBps: number;
  storedRetainagePctBps: number;
  /** Days after the application date the GC has to pay under the subcontract; null when not set. */
  payTermsDays: number | null;
  /** What the days count from: the application date or the end of the period billed. */
  payTermsBasis: PayTermsBasis;
  /** Pay-when-paid outer limit in days from the application date ("in any event within 90 days"); null when none. */
  payTermsOuterDays: number | null;
  /** Interest on late payment (src/shared/late-interest.ts): basis points per period, or null. */
  lateInterestBps: number | null;
  lateInterestPer: LateInterestPer;
  lateInterestMethod: LateInterestMethod;
  lateInterestSource: string | null;
  /** The application summary PDF carries a notary block (jurat and seal box). */
  notaryBlock: boolean;
  /** The GC's monthly billing cutoff, day of the month (31: the last day); null when not set. */
  billingDay: number | null;
  /** Georgia: a notice of commencement was filed for the job (true), was not (false), or not known. */
  gaNocFiled: boolean | null;
  /** Georgia: the contractor's name and address as the notice of commencement shows them, or null. */
  gaNocContractor: string | null;
  /** Massachusetts: a notice of contract was filed or recorded (true), was not (false), or not known. */
  maNoticeOfContract: boolean | null;
  /** The property type where a state's waiver form turns on it (src/shared/property-type.ts), or null. */
  propertyType: PropertyType | null;
  /** The county the property is in, without the word "County" ("Travis"), or null. */
  propertyCounty: string | null;
  /** The city or town the property is in, or null. */
  propertyCity: string | null;
  /** Lien deadline inputs (src/shared/lien-deadline.ts): the property's state, or null. */
  lienState: string | null;
  lienResidential: boolean;
  lastFurnishedOn: string | null;
  workCompletedOn: string | null;
  noticeOfCompletionOn: string | null;
  /** A California public job: the contractor checked that no notice of completion was recorded. */
  noNoticeOfCompletion: boolean;
  /** A Kentucky public job: the day the lien statement was filed (KRS 376.230); dates the suit. */
  kyLienFiledOn: string | null;
  /** A public job (src/shared/public-jobs.ts): "federal", "state_local", or null (private). */
  publicOwner: PublicOwner | null;
  /** Federal job: who the company contracted with, or null when not said. */
  millerTier: MillerTier | null;
  /** Where the job's lines sit under the GC's Procore SOV positions, or null when never saved. */
  procoreSsov: ProcoreSsovPlacement | null;
  status: "active" | "closed";
  /** Mid-job start: the last application made before the job moved here, or null. */
  opening: OpeningDto | null;
  /** The one-click sample job: invented data, not counted toward the plan, PDFs marked SAMPLE. */
  isSample: boolean;
  createdAt: string;
}

export interface OpeningDto {
  appNumber: number;
  periodTo: string;
  previousCertificatesCents: number;
  retainageHeldCents: number | null;
}

export interface SovLineDto {
  id: string;
  itemNumber: string;
  description: string;
  originalCents: number;
  /** Original + all approved change orders. */
  currentCents: number;
  sortOrder: number;
  changeOrderId: string | null;
  /** Mid-job start: work completed to date on the opening application. */
  openingCompletedCents: number;
  /** Mid-job start: retainage on the line released on or before the opening application. */
  openingReleasedCents: number;
  /** The line's own retainage rate; null when it follows each application's rates. */
  retainagePctBps: number | null;
  /** True once a submitted application has computed retainage on the line (rate locked). */
  retainageLocked: boolean;
  /** Unit-price lines (src/shared/unit-price.ts): all null on a lump-sum line. */
  unit: string | null;
  unitPriceMicros: number | null;
  /** Original contract quantity, thousandths (base lines). */
  quantityMilli: number | null;
}

/** One unit-price line's quantities on one application (pay-app page, CSV and PDF). */
export interface LineQuantityDto {
  unit: string;
  unitPriceMicros: number;
  /** Original contract quantity, thousandths; null when the line has none (a change-order line). */
  contractQuantityMilli: number | null;
  /** Quantity entered on this application; null when its work (if any) was entered in dollars. */
  thisPeriodMilli: number | null;
  /** Through this application. */
  toDateMilli: number;
  /** False when some work to date was entered in dollars and converted back at the unit price. */
  exact: boolean;
}

export interface ChangeOrderDto {
  id: string;
  number: string;
  description: string;
  status: ChangeOrderStatus;
  approvedOn: string | null;
  /**
   * Set when it was approved on or before the end of a pay app already submitted: the day after
   * that period, from which it counts; null: it counts from `approvedOn`.
   */
  countsFrom: string | null;
  /** Date the request went to the GC; null when not recorded. */
  submittedOn: string | null;
  /** Calendar days of contract time requested; 0 = no change; null = not stated. */
  scheduleDays: number | null;
  /** Date an email draft about it was last copied or opened here ("last chased"); null: never. */
  lastEmailedOn: string | null;
  /** Date it was entered here (YYYY-MM-DD, UTC). */
  createdOn: string;
  totalCents: number;
  /** The items' cost budget changes added up; null when none is stated. */
  budgetCents: number | null;
  /** The job-cost budget its approval moved; null: none moved (src/shared/change-order-budget.ts). */
  budgetMovedCents: number | null;
  items: {
    id: string;
    sovLineId: string;
    amountCents: number;
    budgetCents: number | null;
    budgetSplit: BudgetSplit | null;
  }[];
}

export interface RfiDto {
  id: string;
  number: number;
  subject: string;
  question: string;
  suggestion: string | null;
  reference: string | null;
  sentOn: string | null;
  responseDueOn: string | null;
  answeredOn: string | null;
  answer: string | null;
  answeredBy: string | null;
  costImpact: RfiImpact | null;
  timeImpact: RfiImpact | null;
  changeOrderId: string | null;
  /** Number of the linked change order, for display; null when none is linked. */
  changeOrderNumber: string | null;
  /** Computed for today (src/shared/rfi.ts). */
  status: RfiStatus;
  daysOutstanding: number | null;
  daysOverdue: number;
  needsChangeOrder: boolean;
  /** Files kept with the RFI (marked-up sheets, photos, the response). */
  fileCount: number;
}

export interface PunchItemDto {
  id: string;
  number: number;
  description: string;
  location: string | null;
  source: PunchSource | null;
  listedOn: string | null;
  dueOn: string | null;
  completedOn: string | null;
  completedBy: string | null;
  acceptedOn: string | null;
  acceptedBy: string | null;
  disputeNote: string | null;
  /** Computed for today (src/shared/punch-list.ts). */
  status: PunchStatus;
  daysOverdue: number;
  /** Photos kept with the item (services/payapps/punch-item-files.ts). */
  fileCount: number;
}

export interface LowerTierWaiverDto {
  id: string;
  payAppId: string;
  party: string;
  partyKind: LowerTierPartyKind | null;
  /** Where the request goes; null: not entered (the draft then opens unaddressed). */
  partyEmail: string | null;
  kind: WaiverKind;
  throughDate: string | null;
  amountCents: number | null;
  requestedOn: string | null;
  receivedOn: string | null;
  note: string | null;
  status: LowerTierStatus;
  /** Days since the request while it is still out; null when received or never asked. */
  daysWaiting: number | null;
  /**
   * The signed waiver's file(s), filed on this row: pay-application attachments (so they go in the
   * backup packet), downloaded at .../pay-apps/:payAppId/attachments/:id. Oldest first.
   */
  files: { id: string; fileName: string; contentType: string; sizeBytes: number }[];
}

/** GET .../lower-tier-waivers?payAppId=: one application's list, or every application's on the job. */
export interface LowerTierWaiversDto {
  items: LowerTierWaiverDto[];
  /** Per pay app id, for the items returned. */
  summaries: Record<string, LowerTierSummary>;
  /** The parties on the latest earlier application's list, for the suggestions; [] without payAppId. */
  previous: { party: string; partyKind: LowerTierPartyKind | null }[];
  /**
   * The email address last saved for each party on any of the company's lower-tier rows, keyed by
   * lowerTierPartyKey: a supplier's AP address is the same on every job, so a new row and a row
   * without its own address open the request draft addressed to it.
   */
  partyEmails: Record<string, string>;
  /** Whether the org's plan lets members change the list (Crew and up, with lien waivers). */
  canEdit: boolean;
  today: string;
}

export interface PunchListDto {
  items: PunchItemDto[];
  summary: PunchListSummary;
  /** The number the next new item gets. */
  nextNumber: number;
  today: string;
}

export interface ScheduleActivityDto {
  id: string;
  number: number;
  name: string;
  trade: string | null;
  startOn: string;
  finishOn: string;
  percentComplete: number;
  predecessorNumber: number | null;
  lagDays: number;
  notes: string | null;
  /** The P6 activity ID it was imported from (src/shared/schedule-xer.ts); null: typed. */
  sourceCode: string | null;
  /** Computed for today (src/shared/schedule.ts). */
  status: ActivityStatus;
  /** Workdays from start to finish, both counted. */
  workdays: number;
  /** The first day it can start after its predecessor; null without one. */
  earliestStart: string | null;
  /** Starts before its predecessor finishes, or waits for one not on the schedule; null: fine. */
  sequenceProblem: string | null;
  inLookahead: boolean;
}

export interface ScheduleDto {
  activities: ScheduleActivityDto[];
  summary: ScheduleSummary;
  lookahead: LookaheadWindow;
  nextNumber: number;
  today: string;
  /** Every holiday the company lists, in date order: the workday math left them out. */
  holidays: CompanyHolidayDto[];
}

/** One of the company's holidays (GET /api/orgs/:orgId/schedule/holidays). */
export interface CompanyHolidayDto {
  id: string;
  on: string;
  name: string;
}

export interface CompanyHolidaysDto {
  holidays: CompanyHolidayDto[];
  /** MAX_COMPANY_HOLIDAYS. */
  max: number;
}

/** GET /api/orgs/:orgId/schedule/crews: every active job's open work in the window, by crew. */
export interface CrewLookaheadDto {
  groups: CrewLookaheadGroup[];
  lookahead: LookaheadWindow;
  /** Active jobs with at least one activity in the window. */
  jobCount: number;
  /** More open activities than the page lists (MAX_CREW_LOOKAHEAD_ROWS); the earliest are shown. */
  truncated: boolean;
  today: string;
}

/** POST .../schedule/:activityId/shift: the schedule after the move, and what was and was not moved. */
/** POST .../schedule/import: the schedule after the import, and what it added and updated. */
export interface ScheduleImportDto {
  schedule: ScheduleDto;
  added: number;
  updated: number;
}

export interface ScheduleShiftDto {
  schedule: ScheduleDto;
  moved: number[];
  skippedDone: number[];
}

export interface CloseoutItemDto {
  id: string;
  kind: CloseoutKind;
  title: string;
  requiredBy: string | null;
  dueOn: string | null;
  sentOn: string | null;
  acceptedOn: string | null;
  acceptedBy: string | null;
  waivedNote: string | null;
  note: string | null;
  /** Computed for today (src/shared/closeout.ts). */
  status: CloseoutStatus;
  daysOverdue: number;
  /** Files kept with the document (services/payapps/closeout-files.ts). */
  files: number;
}

export interface CloseoutDto {
  items: CloseoutItemDto[];
  summary: CloseoutSummary;
  /** The job's punch list counts, read with the checklist for the retainage check. */
  punch: PunchListSummary;
  retainage: RetainagePosition;
  readiness: CloseoutReadiness;
  today: string;
}

export interface RfiLogDto {
  items: RfiDto[];
  summary: RfiLogSummary;
  /** The number the next new RFI gets. */
  nextNumber: number;
  today: string;
}

export interface EstimateLineDto {
  id: string;
  bidItem: string;
  category: CostCategory;
  description: string;
  quantityMilli: number;
  unit: string | null;
  unitCostMicros: number;
  /** The sub quoting a subcontract line, or null. */
  vendor: string | null;
  /** quantity × unit cost, in cents. */
  costCents: number;
}

export interface EstimateSummaryDto {
  id: string;
  number: number;
  label: string;
  name: string;
  gcName: string;
  gcContactName: string | null;
  gcContactEmail: string | null;
  location: string | null;
  bidDueOn: string | null;
  sentOn: string | null;
  decidedOn: string | null;
  /** The last day an email draft to the GC was copied or opened from PayApps; null: never. */
  lastEmailedOn: string | null;
  status: EstimateStatus;
  validDays: number;
  markupBps: Record<CostCategory, number>;
  materialTaxBps: number;
  inclusions: string | null;
  exclusions: string | null;
  notes: string | null;
  projectId: string | null;
  totals: EstimateTotals;
  bidItemCount: number;
  lineCount: number;
}

export interface EstimateDetailDto extends EstimateSummaryDto {
  lines: EstimateLineDto[];
  bidItems: BidItemTotal[];
  /** Why it cannot be marked won yet ([] when it can). */
  winProblems: string[];
  /** Whether winning also sets the job's cost budgets (job costing is Crew and up). */
  budgetsOnWin: boolean;
  /** Bid item key to add/deduct alternate (shared/estimate.ts `Alternates`). */
  alternates: Alternates;
  /** Won: the keys of the alternates the GC accepted; [] otherwise. */
  acceptedAlternates: string[];
  /**
   * The subs and suppliers already on the company's jobs' commitments, most used first (at most
   * 500): the spellings a won bid's subcontracts and purchase orders take, and the editor's
   * suggestions for a line's supplier or sub.
   */
  knownVendors: string[];
}

export interface EstimateListDto {
  items: EstimateSummaryDto[];
  /** Totals of the open (draft and sent) estimates, and the hit rate of the decided ones. */
  pipeline: { openCount: number; openPriceCents: number; wonCount: number; lostCount: number };
  nextNumber: number;
}

export interface PayAppDto {
  id: string;
  projectId: string;
  number: number;
  periodFrom: string;
  periodTo: string;
  applicationDate: string;
  retainagePctBps: number;
  storedRetainagePctBps: number;
  status: PayAppStatus;
  submittedAt: string | null;
  certifiedAmountCents: number | null;
  certifiedAt: string | null;
  paidAt: string | null;
  notes: string | null;
  currentPaymentDueCents: number;
  totalEarnedLessRetainageCents: number;
  /** GC-certified amount, else line 8 (src/shared/payments.ts). */
  expectedCents: number;
  /** Counted as paid: everything once paid, else the payments recorded so far. */
  paidCents: number;
  /** Still owed on a sent application. */
  remainingCents: number;
  /**
   * Counted as paid but with no payment recorded behind it (marked paid in full without a date or
   * check): what "Record it as a payment" would record. 0 otherwise.
   */
  unrecordedCents: number;
  /** The balance closed without payment (paid short), or null (src/shared/payments.ts). */
  shortClose: ShortCloseDto | null;
  /** Pay-when-paid: the day the owner paid the GC for this application, or null. */
  ownerPaidOn: string | null;
}

export interface ShortCloseDto {
  cents: number;
  reason: ShortCloseReason;
  note: string | null;
  closedOn: string;
}

export interface PaymentDto {
  id: string;
  amountCents: number;
  receivedOn: string;
  reference: string | null;
  /** A joint check: the second payee (a supplier) and its share of the check; both null otherwise. */
  jointPayee: string | null;
  jointPayeeCents: number | null;
  createdAt: string;
}

export interface PayAppDetailDto extends PayAppDto {
  computed: ComputedApplication;
  /** Warnings that must be fixed before submitting. */
  blockers: Warning[];
  /** Raw entries keyed by SOV line id (what the editor shows). */
  entries: Record<
    string,
    {
      workThisPeriodCents: number;
      storedMaterialsCents: number;
      retainageReleasedCents: number;
      quantityThisPeriodMilli: number | null;
    }
  >;
  /** Quantities of the unit-price lines, keyed by SOV line id (empty when the job has none). */
  quantities: Record<string, LineQuantityDto>;
  editable: boolean;
  /** Payments received against this application, oldest first. */
  payments: PaymentDto[];
}

export interface ProjectDetailDto extends ProjectDto {
  sovLines: SovLineDto[];
  changeOrders: ChangeOrderDto[];
  payApps: PayAppDto[];
  /** True once a pay app was submitted: original SOV and contract sum are then locked. */
  billingStarted: boolean;
  sovTotalCents: number;
  /** The last day to record a lien on the job, from its state and dates (src/shared/lien-deadline.ts). */
  lienDeadline: LienDeadlineResult;
}

export interface PlanDto {
  key: string;
  name: string;
  description: string;
  priceCents: number;
  annualPriceCents: number | null;
  /** null = unlimited. */
  maxActiveJobs: number | null;
  maxMembers: number | null;
  features: string[];
  purchasable: boolean;
}

export interface BillingDto {
  /** The plan whose limits apply now (Free when there is no usable subscription). */
  plan: { key: string; name: string };
  status: "trialing" | "active" | "past_due" | "paused" | "canceled" | "comp" | "none";
  /** True when a subscription exists but no longer grants its plan (Free limits apply). */
  lapsed: boolean;
  /** past_due only: when access falls back to Free. */
  graceUntil: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  limits: { activeJobs: number | null; members: number | null };
  usage: { activeJobs: number; members: number };
  /** False while paid plans are dark on this deployment. */
  checkoutAvailable: boolean;
  portalAvailable: boolean;
  /** False while this deployment has no file storage: uploads are off and plans say so. */
  attachmentsAvailable: boolean;
  plans: PlanDto[];
}

/** A form packages/lien-waivers offers for a state, as the waiver editor needs it. */
export interface WaiverFormDto {
  id: string;
  kind: WaiverKind;
  title: string;
  source: "statutory" | "generic";
  citation: string | null;
  officialUrl: string | null;
  /** false: the statutory text is not encoded yet; the waiver can be tracked but not printed. */
  printable: boolean;
  /** Set on a form offered for only some jobs in the state (`alternatives`): when to choose it. */
  appliesTo: string | null;
  fields: {
    key: string;
    label: string;
    type: "text" | "multiline" | "date" | "money";
    required: boolean;
    help?: string;
  }[];
  notes: string[];
}

export interface WaiverDto {
  id: string;
  payAppId: string;
  state: string;
  kind: WaiverKind;
  formId: string | null;
  printable: boolean;
  amountCents: number;
  throughDate: string | null;
  status: WaiverStatus;
  sentAt: string | null;
  createdAt: string;
  /**
   * Georgia and Mississippi only: a sent waiver the money recorded does not cover, with its 90 days
   * (O.C.G.A. § 44-14-366(g)(2)) or 60 days (Miss. Code Ann. § 85-7-419(5)(b));
   * src/shared/ga-waiver-clock.ts. Null otherwise.
   */
  gaClock: GaWaiverClock | null;
  /** Georgia or Mississippi: the affidavit of nonpayment as recorded filed (null until then). */
  gaAffidavitFiling: GaAffidavitFilingDto | null;
}

export interface GaAffidavitFilingDto {
  filedOn: string;
  county: string;
  recording: string | null;
  copySentOn: string | null;
  copyMethod: GaCopyMethod | null;
  copyTracking: string | null;
  /** Whether a copy is owed to the contractor at the notice of commencement's address (null: not answered). */
  contractorCopy: GaContractorCopy | null;
  contractorCopySentOn: string | null;
  contractorCopyMethod: GaContractorCopyMethod | null;
  contractorCopyTracking: string | null;
  /** (g)(3): the affidavit that payment in full was received, signed and then recorded. */
  paidAffidavitSignedOn: string | null;
  paidAffidavitRecordedOn: string | null;
  paidAffidavitRecording: string | null;
}

/** GET .../waivers/:id/ga-affidavit: Georgia's or Mississippi's affidavit of nonpayment, filled from the waiver. */
export interface GaAffidavitDto {
  form: NoticeFormDto;
  prefill: Record<string, string | number>;
  clock: GaWaiverClock | null;
}

/** A statutory preliminary notice of right to lien the job's state prescribes (packages/lien-waivers). */
export interface NoticeFormDto {
  id: string;
  title: string;
  citation: string;
  officialUrl: string | null;
  /** Who the statute says the notice goes to, in its words. */
  sendTo: string;
  fields: WaiverFormDto["fields"];
  notes: string[];
}

/** GET /projects/:id/notices: the notices for a state and the values the job already knows. */
export interface NoticeOverviewDto {
  /** Whether the org's plan includes lien waivers and notices (Crew and up). */
  enabled: boolean;
  /** The query's state, else the job's property state (`lienState`), else null. */
  state: string | null;
  notices: NoticeFormDto[];
  /** States with an encoded notice (Arizona, California, Florida, Michigan, Ohio, Texas and Wyoming today). */
  states: string[];
  prefill: Record<string, string>;
  /** The job's owner as entered on the job, if any: the notice goes to the record owner. */
  ownerName: string | null;
  /** California only (state=CA): the notices recorded as given and the § 8204(a) timing. */
  ca: CaNoticeLogDto | null;
  /** Florida only (state=FL): the notices recorded as served and the 45/40-day dates. */
  fl: FlNoticeLogDto | null;
  /** Texas only (state=TX): the notices of claim recorded as sent and the months still owed one. */
  tx: TxNoticeLogDto | null;
}

/** GET .../notices/miller: the Miller Act 90-day notice drafted from a federal job. */
export interface MillerNoticeDto {
  /** Whether the org's plan includes lien waivers and notices (Crew and up). */
  enabled: boolean;
  /**
   * Whether the job needs the notice: "needed" (contracted with one of the prime's subs),
   * "unsure" (the tier is not saved; sending it never hurts), "not-needed" (contracted with the
   * prime), "not-covered" (below the second tier), "not-federal" (the job is not marked federal).
   */
  applies: "needed" | "unsure" | "not-needed" | "not-covered" | "not-federal";
  notice: NoticeFormDto;
  prefill: Record<string, string>;
  /** The job's unpaid money from the cash report: billed and not paid, and retainage held. */
  outstandingCents: number;
  retainageHeldCents: number;
  /** The saved last day of labor or material, if any (the amount and dates run from it). */
  lastFurnishedOn: string | null;
  /** The notice's 90th day (moved back to a Friday on a weekend), when the last day is saved. */
  noticeDueOn: string | null;
  /** The notices recorded as sent, oldest first (src/shared/miller-log.ts reads each). */
  sends: MillerNoticeSendDto[];
  methods: { id: MillerServiceMethod; label: string }[];
  /** The earliest notice delivered on time by a named method; the date shown moves to the suit's. */
  givenOn: string | null;
}

/** A Miller Act 90-day notice recorded as sent to the prime contractor. */
export interface MillerNoticeSendDto {
  id: string;
  recipientNameAddress: string;
  method: MillerServiceMethod;
  sentOn: string;
  deliveredOn: string | null;
  tracking: string | null;
  amountClaimedCents: number | null;
  /** The day it counts as given (delivered, or served by a process server); null until known. */
  givenOn: string | null;
  /** Against the notice's due date; null when either is unknown. */
  onTime: boolean | null;
  timing: string;
  /** Files kept with it: the receipts and proof of delivery (services/payapps/miller-notice-files.ts). */
  fileCount: number;
}

/** A Texas notice of claim recorded as sent to one recipient. */
export interface TxNoticeSendDto {
  id: string;
  kind: TxNoticeKind;
  workMonth: string | null;
  recipient: TxNoticeRecipient;
  recipientNameAddress: string;
  method: TxDeliveryMethod;
  sentOn: string;
  tracking: string | null;
  amountCents: number | null;
  /** The § 53.056 deadline for its month, or the § 53.055 copy's (after § 53.003(e)); null for retainage. */
  dueOn: string | null;
  onTime: boolean | null;
  timing: string;
  /** Files kept with it: the receipts and proof of receipt (services/payapps/tx-notice-files.ts). */
  fileCount: number;
}

/** A month of work the job's pay apps show as unpaid, with its § 53.056 notice date. */
export interface TxUnpaidMonthDto {
  workMonth: string;
  /** The pay apps whose period touches the month and still have a balance. */
  payAppNumbers: number[];
  /** Unpaid on those pay apps, cents (not split by month). */
  unpaidCents: number;
  statutory: string;
  dueOn: string;
  /** Legal holidays the deadline rolled past (§ 53.003(e)). */
  holidays: string[];
  /** Recipients with no notice recorded for the month. */
  missing: TxNoticeRecipient[];
}

export interface TxNoticeLogDto {
  /** Null: not tracked; set it to get the months and the reminder. */
  projectKind: "commercial" | "residential" | null;
  sends: TxNoticeSendDto[];
  /** Unpaid months from the pay apps, oldest first; empty when not tracked. */
  unpaidMonths: TxUnpaidMonthDto[];
  methods: { id: TxDeliveryMethod; label: string }[];
  recipients: { id: TxNoticeRecipient; label: string }[];
  recipientPrefill: Partial<Record<TxNoticeRecipient, string>>;
  /** The saved contract end dates and the retainage deadlines they give (§§ 53.057, 53.052(d)). */
  retainage: TxRetainageDto;
  /** The lien affidavit for unpaid labor or materials (§ 53.052(b)-(c)) and its filing. */
  workAffidavit: TxWorkAffidavitDto;
}

export interface TxWorkAffidavitDto {
  /** The job's last day of work as saved on the job page; null when not entered. */
  lastFurnishedOn: string | null;
  /** What the job's sent pay apps leave unpaid, retainage on them included, cents. */
  outstandingCents: number;
  /** § 53.052(b)-(c): null until the last day of work is saved. */
  affidavit: { statutory: string; due: string; holidays: string[] } | null;
  /** The saved filing; same shape as the retainage affidavit's. Copies are "lien-affidavit-copy". */
  filing: TxRetainageDto["filing"];
}

/** The Texas lien affidavit (§ 53.054) drafted from the job (services/payapps/tx-lien-affidavit.ts). */
export interface TxLienAffidavitDto {
  /** Whether the org's plan includes lien waivers and notices (Crew and up). */
  enabled: boolean;
  /** "retainage" for the affidavit claiming unpaid retainage (§ 53.052(d)), else unpaid work. */
  kind: "work" | "retainage";
  /** The retainage held on the job's latest sent pay app, cents (the retainage version's amount). */
  retainageHeldCents: number;
  /** For the retainage version: whether the original contract's end is saved (its due date). */
  originalEndedOn: string | null;
  notice: NoticeFormDto;
  prefill: Record<string, string>;
  /** The job's street address on file, shown beside the legal description (which it may not be). */
  location: string | null;
  /** What the job's sent pay apps leave unpaid, retainage on them included, cents. */
  outstandingCents: number;
  /** The months those pay apps cover (item 3; for retainage, every billed month) and the notices of
   * claim to the owner recorded (item 8). */
  unpaidMonthCount: number;
  ownerNoticeCount: number;
}

/** Florida's Claim of Lien (§ 713.08) drafted from the job (services/payapps/fl-claim-of-lien.ts). */
export interface FlClaimOfLienDto {
  /** Whether the org's plan includes lien waivers and notices (Crew and up). */
  enabled: boolean;
  notice: NoticeFormDto;
  prefill: Record<string, string>;
  /** The job's street address on file, shown beside the legal description (which it may not be). */
  location: string | null;
  /** What the job's sent pay apps leave unpaid, cents (retainage not included). */
  outstandingCents: number;
  /** The retainage held on the latest sent pay app, cents; added to the amount unpaid. */
  retainageHeldCents: number;
  /** The contract sum to date on the latest sent pay app, cents: the total value. */
  contractSumToDateCents: number;
  /** The last day furnished, from the lien deadline panel, and 90 days after it (§ 713.08(5)). */
  lastFurnishedOn: string | null;
  recordBy: string | null;
  /** Whether a Notice to Owner is recorded as served (it fills the form's service line). */
  ownerNoticeServed: boolean;
  /**
   * The claim as recorded, once entered: the day recorded, the clerk's book and page or instrument
   * number, the day served on the owner, and 15 days after recording (§ 713.08(4)(c)).
   */
  recorded: {
    recordedOn: string;
    recording: string | null;
    servedOn: string | null;
    serveBy: string;
    /** § 713.22(1): one year after recording, the last day to begin an action to enforce the lien. */
    enforceBy: string;
    /** § 713.22(2): the day the owner's notice of contest was served on you, or null. */
    contestServedOn: string | null;
    /** Sixty days after that service, the last day to sue before the lien is extinguished; or null. */
    contestSuitBy: string | null;
  } | null;
}

/** GET /projects/:id/notices/fl/final-affidavit: Florida's contractor's final payment affidavit, drafted. */
export interface FlFinalAffidavitDto {
  /** Whether the org's plan includes lien waivers and notices (Crew and up). */
  enabled: boolean;
  notice: NoticeFormDto;
  prefill: Record<string, string>;
  /** What the job's sent pay apps leave unpaid, cents (retainage not included). */
  outstandingCents: number;
  /** The retainage held on the latest sent pay app, cents; added to the final payment. */
  retainageHeldCents: number;
  /** Whether the owner came from the job's owner (false: the party billed, or nothing). */
  ownerFromJob: boolean;
  /** The vendors on the job's subcontracts and purchase orders, each once. */
  vendors: string[];
}

export interface TxRetainageDto {
  contractEndedOn: string | null;
  originalEndedOn: string | null;
  originalEndedHow: "completed" | "terminated" | "abandoned" | null;
  /** The retainage held on the job's latest sent pay app, cents. */
  retainageHeldCents: number;
  /** § 53.057(a-1): null until a date that starts it is saved. */
  notice: {
    statutory: string;
    due: string;
    holidays: string[];
    /** Which date set it: this company's contract, or a terminated or abandoned original contract. */
    basis: "claimant" | "original";
    missing: TxNoticeRecipient[];
  } | null;
  /** § 53.052(d): null until the original contract's end is saved. */
  affidavit: { statutory: string; due: string; holidays: string[] } | null;
  /** The saved filing of the retainage lien affidavit; null until its day is saved. */
  filing: {
    filedOn: string;
    /** The county clerk's instrument or document number. */
    recording: string | null;
    /** Filed after the § 53.052(d) date; null when that date is not known. */
    late: boolean | null;
    /** § 53.055: the copies' last day (five days after filing, after § 53.003(e)). */
    copyDue: string;
    copyHolidays: string[];
    /** Who has no "affidavit-copy" notice recorded. */
    copyMissing: TxNoticeRecipient[];
    /** § 53.158(a): the suit to foreclose; null when the last day to file is not known. */
    suitDue: string | null;
  } | null;
}

/** A Florida Notice to Owner, or a copy, recorded as served on one person. */
export interface FlNoticeSendDto {
  id: string;
  recipient: FlNoticeRecipient;
  recipientNameAddress: string;
  method: FlServiceMethod;
  sentOn: string;
  deliveredOn: string | null;
  /** How it came back undelivered (§ 713.18(3)(a)2.); null when not returned. */
  returnedAs: FlReturnReason | null;
  tracking: string | null;
  /** When it counts as served (§ 713.18); null without a first day, or when a delivery date is needed. */
  servedOn: string | null;
  basis: FlServedBasis | null;
  /** Against the 45 days (§ 713.06(2)(a)); null when unknown. */
  onTime: boolean | null;
  /** One line on how it counts, from the package; null without a first day. */
  timing: string | null;
  /** Files kept with it: the mail log, tracking or delivery proof (services/payapps/fl-notice-files.ts). */
  fileCount: number;
}

export interface FlNoticeLogDto {
  firstFurnishedOn: string | null;
  /** First day plus 45 calendar days (§ 713.06(2)(a)), or null. */
  serveBy: string | null;
  /** First day plus 40 calendar days (§ 713.18(2)(b)), or null. */
  mailBy: string | null;
  sends: FlNoticeSendDto[];
  /**
   * Recipients the reminder waits on with no notice recorded yet: the owner, and the contractor
   * when the saved tier is a subcontractor or below (§ 713.06(2)(a)).
   */
  missing: FlNoticeRecipient[];
  /** Who the company contracted with on the job, or null when not saved. */
  tier: FlTier | null;
  tiers: { id: FlTier; label: string }[];
  methods: { id: FlServiceMethod; label: string }[];
  /** The ways back § 713.18(3)(a)2. names, for a mailed or carried notice. */
  returnReasons: { id: FlReturnReason; label: string }[];
  recipients: { id: FlNoticeRecipient; label: string }[];
  /** Name and address the job already holds for each recipient. */
  recipientPrefill: Partial<Record<FlNoticeRecipient, string>>;
}

/** A California preliminary notice recorded as given to one person. */
export interface CaNoticeSendDto {
  id: string;
  recipient: CaNoticeRecipient;
  recipientNameAddress: string;
  method: CaNoticeMethod;
  givenOn: string;
  /** § 8116: when notice is complete (five days after mailing for Code Civ. Proc. § 415.20). */
  completeOn: string;
  place: string;
  tracking: string | null;
  /** Against the § 8204(a) date; null when no first-furnished date is entered. */
  onTime: boolean | null;
  /** A late notice covers work from this day (§ 8204(a)); null when on time or unknown. */
  coversWorkFrom: string | null;
  /** Receipts and proofs kept with the record (§ 8118(b)); 0 when none. */
  fileCount: number;
}

export interface CaNoticeLogDto {
  firstFurnishedOn: string | null;
  /** First-furnished date plus 20 calendar days, or null. */
  dueOn: string | null;
  sends: CaNoticeSendDto[];
  /** § 8200(a) recipients with no notice recorded yet. */
  missing: CaNoticeRecipient[];
  methods: { id: CaNoticeMethod; label: string }[];
  recipients: { id: CaNoticeRecipient; label: string }[];
  /** Name and address the job already holds for each recipient. */
  recipientPrefill: Partial<Record<CaNoticeRecipient, string>>;
}

export interface WaiverOverviewDto {
  /** Whether the org's plan includes lien waivers (Crew and up). */
  enabled: boolean;
  items: WaiverDto[];
  /** Unconditional waivers this paid application still owes (src/shared/waiver-followup.ts). */
  toSend: WaiverToSend[];
  /** The kind this pay app's status points to (conditional until paid; final once fully billed). */
  suggestedKind: WaiverKind;
  /** Prefill from the job and pay app; the editor shows only the keys the chosen form declares. */
  prefill: Record<string, string | number>;
  /**
   * Forms for `state` (the query's, else the last waiver's on this job, else the job's property
   * state), or [] when none is known.
   */
  state: string | null;
  /** States whose statutory waiver text is encoded (the panel's picker lists them first). */
  statutoryStates: string[];
  forms: WaiverFormDto[];
  /**
   * Forms offered beside `forms` for only some jobs in the state, each with `appliesTo`
   * (Missouri: the unconditional final waiver for residential real property).
   */
  alternatives: WaiverFormDto[];
  /**
   * The job's Georgia notice of commencement, as recorded on the job: it preselects the answer on an
   * affidavit of nonpayment's copy to the contractor and says where that copy goes.
   */
  gaNoc: { filed: boolean | null; contractor: string | null };
  /** The job's property type, which starts Missouri's unconditional final waiver on its form. */
  propertyType: PropertyType | null;
  /** The job's Massachusetts notice of contract, which starts a conditional progress waiver on § 32(4)'s form. */
  maNoticeOfContract: boolean | null;
}

/** QuickBooks Online for one company (docs/QUICKBOOKS.md). */
export interface QuickBooksStatusDto {
  /** The operator has configured the integration (else it is dark and cannot be connected). */
  available: boolean;
  /** "fake" in tests and the offline demo. */
  mode: "sandbox" | "production" | "fake" | null;
  /** The company's plan includes it (Crew and up). */
  planIncludes: boolean;
  connection: {
    realmId: string;
    environment: string;
    connectedAt: string;
    /** After this date QuickBooks must be reconnected (renewed each time tokens refresh). */
    refreshExpiresAt: string;
    /**
     * The company's own item that work lines are billed with; null means PayApps' default
     * ("Contract Billing" under "Contract Income", created on the first send).
     */
    invoiceItem: { id: string; name: string } | null;
    /** Payments go to QuickBooks as they are recorded (admin's opt-in, off by default). */
    autoSendPayments: boolean;
  } | null;
}

/**
 * What happened to a payment just recorded when the company sends payments to QuickBooks
 * automatically. Absent or null: nothing was tried (off, not connected, or the application's
 * invoice is not in QuickBooks). `sent: false` carries the reason; the payment is recorded anyway.
 */
export interface QuickBooksAutoSendDto {
  sent: boolean;
  message: string | null;
}

/** An item in the connected QuickBooks company that a pay application's work can be billed with. */
export interface QuickBooksItemDto {
  id: string;
  name: string;
  type: string;
  /** The income account the item posts to, when QuickBooks names it. */
  incomeAccountName: string | null;
}

export interface QuickBooksItemsDto {
  items: QuickBooksItemDto[];
  /** The item chosen now (null: the default), as stored. */
  current: { id: string; name: string } | null;
  /** The name of the item used when none is chosen. */
  defaultItemName: string;
  defaultAccountName: string;
  /**
   * Every job (the sample left out) and the item its work lines are billed with when it differs
   * from the company's (null: the company's), for this QuickBooks company only.
   */
  jobs: QuickBooksJobItemDto[];
}

/** One job's own QuickBooks item (docs/QUICKBOOKS.md, "An item per job"). */
export interface QuickBooksJobItemDto {
  projectId: string;
  name: string;
  number: string | null;
  status: "active" | "closed";
  item: { id: string; name: string } | null;
  /** How many of its schedule-of-values lines have their own item in this QuickBooks company. */
  linesWithOwnItem: number;
}

/**
 * One job's schedule-of-values lines and the item each one's work is billed with when it differs
 * from the job's and the company's (docs/QUICKBOOKS.md, "An item per line").
 */
export interface QuickBooksLineItemsDto {
  projectId: string;
  name: string;
  number: string | null;
  /** The item a line without its own is billed with: the job's, else the company's, else the default. */
  fallbackItemName: string;
  items: QuickBooksItemDto[];
  lines: QuickBooksLineItemDto[];
}

export interface QuickBooksLineItemDto {
  sovLineId: string;
  itemNumber: string;
  description: string;
  item: { id: string; name: string } | null;
}

/** A QuickBooks class or location (department), active in the connected company. */
export interface QuickBooksTrackingCategoryDto {
  id: string;
  name: string;
  /** With its parents, "New work:Tenant improvements". */
  fullName: string;
}

/**
 * Class and location per job (docs/QUICKBOOKS.md, "Class and location per job"), for companies on
 * QuickBooks Plus or Advanced that track them. Read live from the connected company.
 */
export interface QuickBooksTrackingDto {
  /** How the company tracks classes: off, one per transaction, or one per line. */
  classTracking: "off" | "per-transaction" | "per-line";
  locationTracking: boolean;
  /** What the company calls locations ("Location" unless it renamed them, e.g. "Division"). */
  locationLabel: string;
  /** Empty while that kind of tracking is off. */
  classes: QuickBooksTrackingCategoryDto[];
  locations: QuickBooksTrackingCategoryDto[];
  /** Every job (the sample left out, closed jobs last) and its class and location, if any. */
  jobs: QuickBooksJobTrackingDto[];
}

export interface QuickBooksJobTrackingDto {
  projectId: string;
  name: string;
  number: string | null;
  status: "active" | "closed";
  /** As stored for this QuickBooks company (null: none). */
  class: { id: string; name: string } | null;
  location: { id: string; name: string } | null;
}

export interface QuickBooksInvoiceLineDto {
  kind: "work" | "certificate_gap" | "retainage_held" | "retainage_released";
  /** The schedule-of-values line for a work line; null for the retainage line. */
  sovLineId: string | null;
  description: string;
  amountCents: number;
  /** The QuickBooks item a work line is billed with (its line's own, else the job's or company's); null for retainage. */
  itemName?: string | null;
}

/** One pay application's QuickBooks state: what was sent, or what would be sent. */
export interface PayAppQuickBooksDto {
  status: QuickBooksStatusDto;
  sent: {
    invoiceId: string;
    docNumber: string;
    totalCents: number;
    lineCount: number;
    sentAt: string;
    realmId: string;
  } | null;
  /** The invoice this application would become (null for a draft or when it cannot be billed). */
  preview: {
    docNumber: string;
    customerName: string;
    /** The QuickBooks item the work lines are billed with (the retainage line uses "Retainage"). */
    workItemName: string;
    lines: QuickBooksInvoiceLineDto[];
    totalCents: number;
    /** The invoice's billing email (QuickBooks BillEmail): the job's GC billing contact. */
    billEmail: string | null;
    /** Why there is no billing email (none on the job, or one QuickBooks would refuse). */
    billEmailNote: string | null;
    /**
     * The job's QuickBooks class and location, as chosen on the QuickBooks page (null: none). Sent
     * only while the company tracks them; a class goes on every line or on the invoice, as the
     * company's setting says.
     */
    className?: string | null;
    locationName?: string | null;
  } | null;
  /** Why there is no preview (draft, nothing to bill, negative line 8). */
  previewProblem: string | null;
  /** Payments received on this application and whether each is in QuickBooks yet. */
  payments: QuickBooksPaymentDto[];
  /** The balance closed short, and whether it is a credit memo in QuickBooks yet; null when none. */
  shortCredit: QuickBooksShortCreditDto | null;
  certificateCredit: QuickBooksCertificateCreditDto | null;
}

/**
 * The GC's cut on the certificate (certified below the invoice's line 8) as a QuickBooks credit
 * memo on this invoice, since the next application bills it again (docs/QUICKBOOKS.md, "A cut on
 * the certificate"). Null when there is no cut, or the balance closed short credit already took it.
 */
export interface QuickBooksCertificateCreditDto {
  /** The cut now: the invoice's total less the certified amount. */
  cents: number;
  certifiedAmountCents: number;
  invoiceTotalCents: number;
  sent: {
    creditMemoId: string | null;
    docNumber: string | null;
    byHand: boolean;
    applied: boolean;
    /** What was credited; differs from `cents` when the certified amount was corrected since. */
    amountCents: number;
    sentAt: string;
  } | null;
}

/** A balance closed short as a QuickBooks credit memo (docs/QUICKBOOKS.md, "Balance closed short"). */
export interface QuickBooksShortCreditDto {
  cents: number;
  reason: ShortCloseReason;
  closedOn: string;
  /** Null until sent (or marked as already entered in QuickBooks by hand). */
  sent: {
    creditMemoId: string | null;
    docNumber: string | null;
    byHand: boolean;
    /**
     * False when QuickBooks applied the credit to another invoice of the GC on its own (the
     * company's "Automatically apply credits" setting): the bookkeeper moves it there.
     */
    applied: boolean;
    sentAt: string;
  } | null;
  /** Why it cannot be sent yet (a payment on the application not in QuickBooks), or null. */
  waitingFor: string | null;
}

/** One payment received, as QuickBooks sees it (docs/QUICKBOOKS.md, "Payments received"). */
export interface QuickBooksPaymentDto {
  paymentId: string;
  amountCents: number;
  receivedOn: string;
  reference: string | null;
  /** Null until sent (or marked as already entered in QuickBooks by hand). */
  sent: {
    /** The QuickBooks payment id; null when it was entered in QuickBooks by hand. */
    qboPaymentId: string | null;
    byHand: boolean;
    sentAt: string;
  } | null;
  /** A joint check: the supplier named on it and its share; both null otherwise. */
  jointPayee: string | null;
  jointPayeeCents: number | null;
  /** The supplier's share as a QuickBooks bill payment; null until sent or marked by hand. */
  jointShare: {
    /** The QuickBooks bill payment id; null when it was entered in QuickBooks by hand. */
    qboBillPaymentId: string | null;
    byHand: boolean;
    vendorName: string | null;
    bankAccountName: string | null;
    amountCents: number;
    sentAt: string;
  } | null;
}

/**
 * GET .../payments/:paymentId/quickbooks/joint-share: what the form needs to send a joint check's
 * supplier share to QuickBooks as a bill payment (docs/QUICKBOOKS.md, "Joint checks").
 */
export interface QuickBooksJointShareOptionsDto {
  payee: string;
  shareCents: number;
  vendors: { id: string; displayName: string }[];
  /** The vendor whose name matches the supplier on the check, when exactly one does. */
  matchedVendorId: string | null;
  /** The vendor the bills below belong to (the one asked for, else the match); null for none. */
  vendorId: string | null;
  bills: {
    id: string;
    docNumber: string | null;
    txnDate: string | null;
    dueDate: string | null;
    totalCents: number;
    balanceCents: number;
  }[];
  /** The bills ticked by default: the oldest ones whose balances cover the share. */
  suggestedBillIds: string[];
  bankAccounts: { id: string; name: string }[];
}

/** Answer of POST .../pay-apps/:payAppId/retainage-release (preview, or applied with `detail`). */
export interface RetainageReleaseDto {
  plan: ReleasePlan;
  applied: boolean;
  detail?: PayAppDetailDto;
}

/** One entry in a pay application's history (src/shared/pay-app-history.ts). */
/** One change to a job outside its pay applications (src/shared/job-history.ts). */
export interface JobEventDto {
  id: string;
  action: JobEventAction;
  subjectId: string | null;
  data: JobEventData;
  /** The sentence the history shows. */
  text: string;
  /** Who did it; null when that user's account was deleted. */
  actor: { name: string; email: string } | null;
  at: string;
}

export interface PayAppEventDto {
  id: string;
  payAppId: string;
  payAppNumber: number;
  action: PayAppEventAction;
  data: PayAppEventData;
  /** The sentence the history shows. */
  text: string;
  /** Who did it; null when that user's account was deleted. */
  actor: { name: string; email: string } | null;
  at: string;
}

/**
 * A payment recorded on an application whose invoice is in QuickBooks, but not itself sent there
 * (or marked as entered by hand): a refused automatic send, or one never sent. Listed on the cash
 * report so it can be sent from there (docs/QUICKBOOKS.md, "Not yet in QuickBooks").
 */
export interface UnsentQuickBooksPaymentDto {
  paymentId: string;
  projectId: string;
  projectName: string;
  projectNumber: string | null;
  payAppId: string;
  payAppNumber: number;
  docNumber: string;
  amountCents: number;
  receivedOn: string;
  reference: string | null;
  /** The invoice is in another QuickBooks company than the one connected now: enter it by hand. */
  otherCompany: boolean;
}

export interface UnsentQuickBooksPaymentsDto {
  status: QuickBooksStatusDto;
  payments: UnsentQuickBooksPaymentDto[];
}

/** Interest a late payment earned, sent to QuickBooks as its own invoice (or marked as entered there). */
export interface QuickBooksInterestInvoiceDto {
  payAppId: string;
  /** Null when an editor marked it as already entered in QuickBooks by hand. */
  invoiceId: string | null;
  docNumber: string | null;
  byHand: boolean;
  amountCents: number;
  sentAt: string;
  /** Sent to a QuickBooks company other than the one connected now. */
  otherCompany: boolean;
}

/** GET /api/orgs/:orgId/quickbooks/interest-invoices: for the cash page's paid-late list. */
export interface QuickBooksInterestInvoicesDto {
  status: QuickBooksStatusDto;
  invoices: QuickBooksInterestInvoiceDto[];
}

/** GET/PUT /api/orgs/:orgId/getting-started/reminders: the member's own reminder emails. */
export interface ReminderSettingDto {
  /** The getting-started reminders go to owners only; false means this member gets none anyway. */
  sentToRole: boolean;
  /** Not stopped (by this switch or the email's link). */
  on: boolean;
}

export interface InsuranceCertificateDto {
  id: string;
  kind: InsuranceKind;
  label: string | null;
  carrier: string | null;
  policyNumber: string | null;
  effectiveOn: string | null;
  expiresOn: string;
  notes: string | null;
  archived: boolean;
  /** certificateName() of it. */
  name: string;
  /** On the server's today (UTC); archived certificates still get one. */
  status: InsuranceStatus;
  daysLeft: number;
  updatedAt: string;
  /** The files kept with it (the certificate PDF, endorsements), newest first. */
  files: InsuranceFileDto[];
  /** The jobs whose GC holds it (certificate holders), by job name. */
  holders: CertificateHolder[];
  /** Limits in cents as typed from the certificate, null when not typed. */
  eachOccurrenceCents: number | null;
  aggregateCents: number | null;
  /** What the certificate shows (src/shared/insurance-requirements.ts). */
  additionalInsured: boolean;
  waiverOfSubrogation: boolean;
  primaryNoncontributory: boolean;
}

/** A company document: a license, the W-9, a bonding letter... (src/shared/company-documents.ts). */
export interface CompanyDocumentDto {
  id: string;
  kind: CompanyDocumentKind;
  label: string | null;
  issuer: string | null;
  jurisdiction: string | null;
  classification: string | null;
  /** Always null for a W-9 (its number is a taxpayer identification number, never stored). */
  number: string | null;
  effectiveOn: string | null;
  expiresOn: string | null;
  notes: string | null;
  archived: boolean;
  /** documentName() of it. */
  name: string;
  /** On the server's today (UTC); "no_expiry" when no expiry date is typed. */
  status: CompanyDocumentStatus;
  daysLeft: number | null;
  /** The files kept with it (the license card, the bonding letter PDF), newest first. */
  files: InsuranceFileDto[];
  /** The jobs whose GC has been sent it (documents page, "Sent to…"), by job name. */
  holders: CertificateHolder[];
  updatedAt: string;
}

export interface CompanyDocumentListDto {
  /** Active first, then archived; each group by expiry date (no date last). */
  items: CompanyDocumentDto[];
  /** The server's today (UTC, YYYY-MM-DD) the statuses were computed on. */
  today: string;
}

/** One sub-subcontractor certificate (GET /api/orgs/:orgId/sub-certificates). */
export interface SubCertificateDto {
  id: string;
  vendor: string;
  email: string | null;
  kind: InsuranceKind;
  label: string | null;
  carrier: string | null;
  policyNumber: string | null;
  /** The job it was issued for, or null for every job. */
  projectId: string | null;
  projectName: string | null;
  effectiveOn: string | null;
  expiresOn: string;
  additionalInsured: boolean;
  waiverOfSubrogation: boolean;
  primaryNoncontributory: boolean;
  /** The limits the certificate shows, in cents; null when not typed. */
  eachOccurrenceCents: number | null;
  aggregateCents: number | null;
  notes: string | null;
  archived: boolean;
  /** The files kept with it (the ACORD 25 PDF, endorsements), newest first. */
  files: InsuranceFileDto[];
  /** On the server's today (UTC). */
  status: "current" | "expiring" | "expired";
  daysLeft: number;
  updatedAt: string;
}

export interface SubCertificateListDto {
  /** Active first, then archived; each by vendor, then expiry date. */
  items: SubCertificateDto[];
  /**
   * Open-job subcontracts without a current GL or workers' comp certificate on file, or whose
   * certificate falls short of a requirement the job flows down to subs.
   */
  gaps: SubCertificateGap[];
  /** Distinct subcontract vendor names on open jobs, for the form's suggestions. */
  vendors: string[];
  /** The server's today (UTC, YYYY-MM-DD). */
  today: string;
}

/** One sub-subcontractor W-9 or license (GET /api/orgs/:orgId/sub-documents). */
export interface SubDocumentDto {
  id: string;
  vendor: string;
  email: string | null;
  kind: SubDocumentKind;
  label: string | null;
  jurisdiction: string | null;
  /** A license's number; always null for a W-9 (the TIN is never stored). */
  number: string | null;
  effectiveOn: string | null;
  expiresOn: string | null;
  notes: string | null;
  archived: boolean;
  /** On the server's today (UTC); "no_expiry" with no expiry date. */
  status: "current" | "expiring" | "expired" | "no_expiry";
  daysLeft: number | null;
  updatedAt: string;
  /** The files kept with this record (the signed W-9, the license card), newest first. */
  files: InsuranceFileDto[];
}

export interface SubDocumentListDto {
  /** Active first, then archived; each by vendor, then kind, then expiry date. */
  items: SubDocumentDto[];
  /** Open-job subs with no W-9 on file, or a license on file expired or expiring. */
  gaps: SubDocumentGap[];
  /** Distinct subcontract vendor names on open jobs, for the form's suggestions. */
  vendors: string[];
  /** The server's today (UTC, YYYY-MM-DD). */
  today: string;
}

/** GET/PUT /api/orgs/:orgId/insurance/requirements/:projectId. */
export interface JobInsuranceRequirementsDto {
  projectId: string;
  requirements: InsuranceRequirement[];
  /** The requirements checked against the certificates on file on `today`. */
  checks: RequirementCheck[];
  /** The server's today (UTC, YYYY-MM-DD). */
  today: string;
}

/** One file kept with an insurance certificate (the shape of every attachment list item). */
export interface InsuranceFileDto {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  category: "backup" | "photo" | "signed" | "other";
  createdAt: string;
}

export interface InsuranceListDto {
  /** Active first, then archived; each group by expiry date. */
  items: InsuranceCertificateDto[];
  /** The server's today (UTC, YYYY-MM-DD) the statuses were computed on. */
  today: string;
}

/** A cost entered on a job (services/payapps/job-cost.ts). */
export interface JobCostEntryDto {
  id: string;
  sovLineId: string | null;
  incurredOn: string;
  category: CostCategory;
  amountCents: number;
  vendor: string | null;
  description: string | null;
  reference: string | null;
  /** The purchase order or subcontract it is billed against. */
  commitmentId: string | null;
  /** Imported from a QuickBooks bill, check, card charge or vendor credit. */
  fromQuickBooks: boolean;
  createdAt: string;
}

/** A purchase order or lower-tier subcontract on a job, with its figures as of the report date. */
export interface JobCostCommitmentDto {
  id: string;
  sovLineId: string | null;
  kind: CommitmentKind;
  category: CostCategory;
  vendor: string;
  reference: string | null;
  description: string | null;
  committedOn: string;
  amountCents: number;
  /** Costs entered against it, through the report date. */
  invoicedCents: number;
  /** Still to be invoiced (0 when over-invoiced or dated after the report date). */
  openCents: number;
  overInvoicedCents: number;
  afterAsOf: boolean;
  /** Imported from a QuickBooks purchase order. */
  fromQuickBooks: boolean;
  createdAt: string;
}

/** GET /api/orgs/:orgId/projects/:projectId/job-cost */
export interface JobCostDto {
  projectId: string;
  projectName: string;
  /** The sent application billing is read from (latest not in draft); null before the first. */
  billedThrough: { payAppId: string; number: number; periodTo: string } | null;
  report: JobCostReport;
  entries: JobCostEntryDto[];
  /** Purchase orders and subcontracts, by date. */
  commitments: JobCostCommitmentDto[];
  /** Whether the org's plan lets members change budgets and costs (Crew and up). */
  canEdit: boolean;
  /** Each line's budget by cost type against its costs by type (src/shared/cost-type-budget.ts). */
  costTypes: CostTypeReport;
  /** The saved split per line (sovLineId to cents by type), for the edit form. */
  costTypeSplits: Record<string, CostTypeSplit>;
  /**
   * This job's lower-tier subs with a general liability or workers' compensation certificate
   * missing, expired or expiring (src/shared/sub-certificates.ts, jobSubCertificateGaps): warned
   * about on their subcontracts and before a cost is entered for them. Empty on a closed job.
   */
  subInsuranceGaps: SubCertificateGap[];
  /**
   * The same subcontracts with no W-9 on file (once the company keeps any sub document) or a license
   * on file expired or expiring (src/shared/sub-documents.ts, jobSubDocumentGaps): warned, never
   * blocked. Optional for an older cached response.
   */
  subDocumentGaps?: SubDocumentGap[];
  /**
   * The subs and suppliers on the company's jobs (every job's commitments, most used spelling
   * first): the vendor boxes suggest them, and a typed spelling of one is offered the company's own.
   */
  knownVendors: string[];
}

/** One job's row on the org's WIP schedule. */
export interface WipRowDto {
  projectId: string;
  projectName: string;
  projectNumber: string | null;
  gcName: string;
  billedThrough: { number: number; periodTo: string } | null;
  totals: JobCostReport["totals"];
  missingBudgets: number;
  overBudgetLines: number;
}

/** GET /api/orgs/:orgId/reports/wip: active jobs (sample job left out). */
export interface WipReportDto {
  asOf: string;
  rows: WipRowDto[];
  /** Sums of the rows whose estimate is complete. */
  totals: {
    contractCents: number;
    billedToDateCents: number;
    costToDateCents: number;
    earnedRevenueCents: number;
    overBilledCents: number;
    underBilledCents: number;
    projectedGrossProfitCents: number;
  };
  /** Jobs left out of the totals because a budget is missing. */
  incompleteJobs: number;
  canEdit: boolean;
}

/** A job's link to QuickBooks for reading its costs (GET .../job-cost/quickbooks). */
export interface JobCostQuickBooksDto {
  /** True when costs can be read: QuickBooks available, on the plan, connected, not the sample job. */
  available: boolean;
  /** Why not, when `available` is false. */
  reason: string | null;
  /**
   * What this job's costs are tagged to in the connected company: a customer or job, or a class
   * (a company that tracks jobs by class). `name` is the full name ("Parent:Child").
   */
  link: JobCostQboLinkDto | null;
}

export interface JobCostQboLinkDto {
  by: "customer" | "class";
  id: string;
  name: string;
}

/** A QuickBooks class a job can be linked to. */
export interface JobCostQboClassDto {
  id: string;
  /** "Parent:Child" for a sub-class. */
  name: string;
}

/** A QuickBooks customer or job (sub-customer) a job can be linked to. */
export interface JobCostQboCustomerDto {
  id: string;
  /** "Customer:Job" for a job under a customer. */
  name: string;
}

/** One QuickBooks expense line tagged to the job's customer or class, as read now. */
export interface JobCostQboLineDto {
  source: string;
  txnType: "Bill" | "Purchase" | "VendorCredit" | "JournalEntry";
  /** "Bill", "Check", "Card", "Card credit", "Cash", "Vendor credit", "Journal entry". */
  label: string;
  txnDate: string;
  docNumber: string | null;
  vendor: string | null;
  /**
   * The name the import saves when it differs from QuickBooks' spelling: the name already saved
   * for that QuickBooks vendor (renamed or merged here), or the company's spelling of the same
   * company. Null when the import keeps QuickBooks' spelling.
   */
  savedAs: string | null;
  account: string | null;
  description: string | null;
  /** Signed: credits are negative. */
  amountCents: number;
  /** Made from a QuickBooks purchase order: counted against it once that order is imported. */
  fromPurchaseOrder: boolean;
  suggestedCategory: CostCategory;
  /** Set when the line is already a cost in PayApps. */
  imported: {
    entryId: string;
    projectId: string;
    /** False when it was imported into another job (both linked to the same customer or class). */
    thisJob: boolean;
    /** The cost's amount in PayApps, which differs from `amountCents` if the bill changed since. */
    amountCents: number;
  } | null;
}

export interface JobCostQboLinesDto {
  from: string;
  to: string;
  /** What was read: the linked customer or job, or the linked class. */
  link: JobCostQboLinkDto;
  lines: JobCostQboLineDto[];
  /** QuickBooks had more transactions in the window than one read takes; narrow the dates. */
  truncated: boolean;
}

/** One QuickBooks purchase-order line tagged to the job's customer or class: a commitment to import. */
export interface JobCostQboPoLineDto {
  source: string;
  txnDate: string;
  /** The PO number. */
  docNumber: string | null;
  vendor: string | null;
  /** As on JobCostQboLineDto. */
  savedAs: string | null;
  account: string | null;
  description: string | null;
  amountCents: number;
  /** "Open", "Closed" (fully billed, or closed by hand when `manuallyClosed`), or null if unknown. */
  status: "Open" | "Closed" | null;
  manuallyClosed: boolean;
  suggestedCategory: CostCategory;
  /** Set when the line is already a commitment in PayApps. */
  imported: {
    commitmentId: string;
    projectId: string;
    thisJob: boolean;
    /** The commitment's amount in PayApps, which differs if the order changed since. */
    amountCents: number;
  } | null;
}

export interface JobCostQboPoLinesDto {
  from: string;
  to: string;
  link: JobCostQboLinkDto;
  lines: JobCostQboPoLineDto[];
  truncated: boolean;
}

/** One revision on a job's submittal log (src/shared/submittals.ts). */
export interface SubmittalDto {
  id: string;
  number: number;
  revision: number;
  specSection: string | null;
  title: string;
  type: SubmittalType;
  gcReference: string | null;
  submittedOn: string | null;
  requiredBy: string | null;
  returnedOn: string | null;
  action: SubmittalAction | null;
  neededOnSite: string | null;
  leadTimeDays: number | null;
  reviewDays: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET .../submittals: every revision, by number then revision. */
export interface SubmittalLogDto {
  projectName: string;
  gcName: string;
  items: SubmittalDto[];
  nextNumber: number;
  /** Editors and up add and change submittals; viewers read. */
  canEdit: boolean;
}

/** A daily report (field log) on a job (src/shared/daily-reports.ts). */
export interface DailyReportDto {
  id: string;
  reportDate: string;
  weather: string | null;
  tempHighF: number | null;
  tempLowF: number | null;
  delayHours: number | null;
  crew: CrewLine[];
  workPerformed: string | null;
  delays: string | null;
  /** The schedule activity the day's delay held up (src/shared/schedule-delays.ts); null: none. */
  delayActivityId: string | null;
  /** "A-003 Rough-in, level 2"; null when none is named. */
  delayActivityLabel: string | null;
  equipment: string | null;
  deliveries: string | null;
  visitors: string | null;
  safety: string | null;
  notes: string | null;
  /** Workers on site and their hours, from the crew lines. */
  workers: number;
  manHours: number;
  /** Photos and files kept with the report (services/payapps/daily-report-files.ts). */
  fileCount: number;
  /** Who wrote it and who changed it last (display names; null once the user is removed). */
  createdByName: string | null;
  updatedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyReportLogDto {
  projectName: string;
  gcName: string;
  /** Newest first. */
  items: DailyReportDto[];
  summary: DailyReportSummary;
  /** The job's schedule activities, by number, for "the activity the delay held up". */
  activities: { id: string; label: string }[];
  /** The date a new report starts on (today, or the latest weekday without one). */
  suggestedDate: string;
  /** The last date a report may carry (tomorrow in UTC, for contractors west of it). */
  latestDate: string;
  /** Editors and up write reports; viewers read. */
  canEdit: boolean;
}

/** The job's delay log (src/shared/schedule-delays.ts): GET .../schedule/delays. */
export interface DelayLogDto extends DelayLog {
  projectName: string;
  /** The job's activities, by number, to pick one log from. */
  activities: { id: string; label: string }[];
  /** Editors and up attach the log to a change order. */
  canEdit: boolean;
}

/** A T&M ticket on a job (src/shared/tm-tickets.ts). */
export interface TmTicketDto {
  id: string;
  number: number;
  workDate: string;
  description: string;
  location: string | null;
  directedBy: string | null;
  reference: string | null;
  labor: TmLaborLine[];
  material: TmMaterialLine[];
  equipment: TmEquipmentLine[];
  laborMarkupBps: number;
  materialMarkupBps: number;
  equipmentMarkupBps: number;
  notes: string | null;
  pricing: TmPricing;
  signedName: string | null;
  signedTitle: string | null;
  signedOn: string | null;
  /** A drawn signature is kept (GET .../signature.jpg); false when signed on paper or unsigned. */
  hasSignatureImage: boolean;
  /** Signed through an emailed link: the address it went to and when (ISO); null otherwise. */
  signedRemotely: { email: string; at: string } | null;
  /** The latest emailed signature request for this ticket, or null when none was sent. */
  signRequest: TmSignRequestDto | null;
  changeOrderId: string | null;
  changeOrderNumber: string | null;
  stage: TmTicketStage;
  /** Photos and files kept with the ticket (services/payapps/tm-ticket-files.ts). */
  fileCount: number;
  createdByName: string | null;
  updatedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

/** An emailed request to sign a T&M ticket (services/payapps/tm-sign-requests.ts). */
export interface TmSignRequestDto {
  id: string;
  signerName: string;
  signerEmail: string;
  /** "expired" is read from the clock; "canceled" includes a request replaced by a newer one. */
  status: "pending" | "signed" | "canceled" | "expired";
  /** False when no email left PayApps (no mail service, or the send failed). */
  emailSent: boolean;
  sentByName: string | null;
  sentAt: string;
  expiresAt: string;
  signedAt: string | null;
}

/**
 * What the signer sees at /sign/tm/<token>: the field copy (work and quantities, no prices), whose
 * ticket it is, and where the request stands. `state` other than "open" means nothing can be signed.
 */
export interface TmRemoteSignDto {
  state: "open" | "signed" | "expired" | "canceled" | "changed" | "closed";
  contractorName: string;
  projectName: string;
  gcName: string;
  signerName: string;
  ticket: {
    number: number;
    workDate: string;
    description: string;
    location: string | null;
    directedBy: string | null;
    reference: string | null;
    labor: { trade: string; workers: number; hoursEach: number }[];
    material: { description: string; quantity: number; unit: string | null }[];
    equipment: { description: string; hours: number }[];
    manHours: number;
  };
  /** Once signed: who and when. */
  signed: { name: string; title: string | null; on: string } | null;
  expiresAt: string;
  /** The last date the signature may carry (tomorrow in UTC), and the work date it cannot precede. */
  latestDate: string;
}

export interface TmRateSheetDto extends TmRateSheet {
  updatedByName: string | null;
  updatedAt: string;
}

/** Another job's rate sheet, offered as a starting point for this job's (GET rate-sheet/others). */
export interface TmOtherRateSheetDto {
  projectId: string;
  projectName: string;
  gcName: string;
  /** Closed jobs are offered too: last year's job is often the best template. */
  closed: boolean;
  sheet: TmRateSheet;
  updatedAt: string;
}

export interface TmTicketLogDto {
  projectName: string;
  gcName: string;
  /** Newest work first (then the higher number). */
  items: TmTicketDto[];
  summary: TmTicketSummary;
  nextNumber: number;
  /** The last date a ticket may carry (tomorrow in UTC, for contractors west of it). */
  latestDate: string;
  /** Rates for blank lines: the rate sheet's, then the latest ticket's for names not on it. */
  rates: TmRates;
  /** The job's rate sheet, or null when none is saved. */
  rateSheet: TmRateSheetDto | null;
  /**
   * The company's default sheet, or null. A job with no sheet of its own uses it: new tickets start
   * from its markups and blank rates fill from it.
   */
  companyRateSheet: TmRateSheetDto | null;
  /** A first draft of the sheet from the rates on this job's tickets (null with no priced line). */
  rateSheetDraft: TmRateSheet | null;
  /** The job's schedule-of-values lines, for the change order the tickets go on. */
  sovLines: { id: string; itemNumber: string; description: string }[];
  /** A change order number not yet used on the job ("CO-4" after "CO-3"), as a starting point. */
  suggestedChangeOrderNumber: string;
  /** Editors and up write tickets; viewers read. */
  canEdit: boolean;
  /** Admins and owners set the company's default sheet, since it reaches every job. */
  canSetCompanyRateSheet: boolean;
}

/** A price-list item (src/shared/price-list.ts). */
export interface PriceItemDto {
  id: string;
  category: CostCategory;
  code: string | null;
  description: string;
  unit: string | null;
  unitCostMicros: number;
  note: string | null;
  /** ISO timestamp: when its price was last set. */
  updatedAt: string;
}

export interface PriceListDto {
  items: PriceItemDto[];
  /** Items one company may keep. */
  limit: number;
}

/** What a merge (an estimate's lines or a supplier's sheet saved to the list) did. */
export interface PriceMergeDto {
  added: number;
  updated: number;
  unchanged: number;
  /** Descriptions given more than once at different costs; the last was kept. */
  conflicts: string[];
  list: PriceListDto;
}

// ---- Crew timesheets ----

export interface CrewMemberDto {
  id: string;
  name: string;
  trade: string | null;
  rateCents: number | null;
  active: boolean;
  /** Has hours on a timesheet: deactivate instead of deleting. */
  hasHours: boolean;
}

export interface CrewDto {
  members: CrewMemberDto[];
  weekStartDay: number;
  /** The start day can change only while no hours are entered. */
  weekStartLocked: boolean;
  limit: number;
}

export interface TimesheetJobDto {
  id: string;
  name: string;
  number: string | null;
  status: "active" | "closed";
  lines: { id: string; itemNumber: string; description: string }[];
}

export interface TimesheetRowDto {
  workerId: string;
  projectId: string;
  sovLineId: string | null;
  hours: number[];
  regular: number;
  overtime: number;
  wagesCents: number | null;
}

export interface TimesheetWorkerDto {
  workerId: string;
  name: string;
  trade: string | null;
  rateCents: number | null;
  byDay: number[];
  total: number;
  regular: number;
  overtime: number;
  regularPayCents: number | null;
  overtimePayCents: number | null;
  grossCents: number | null;
  projectIds: string[];
}

/** One job and line's labor for the week, and whether it is on the job's costs already. */
export interface TimesheetLaborDto {
  projectId: string;
  projectName: string;
  sovLineId: string | null;
  itemNumber: string | null;
  hours: number;
  overtime: number;
  workers: number;
  wagesCents: number;
  reference: string;
  /** The job-cost amount posted under this reference; null when not posted. */
  postedCents: number | null;
}

export interface TimesheetWeekDto {
  weekStart: string;
  weekEnding: string;
  days: string[];
  weekStartDay: number;
  crew: CrewMemberDto[];
  jobs: TimesheetJobDto[];
  rows: TimesheetRowDto[];
  workers: TimesheetWorkerDto[];
  totals: { hours: number; regular: number; overtime: number; grossCents: number };
  unrated: string[];
  problems: string[];
  /** Wages per job and line (before burden), with what is posted. */
  labor: TimesheetLaborDto[];
  note: string;
}

export interface TimesheetPostDto {
  added: number;
  skipped: number;
  jobs: { projectId: string; projectName: string; added: number; skipped: number }[];
  week: TimesheetWeekDto;
}

/** One OSHA 300 Log case as typed, with the name the log prints (src/shared/osha-log.ts). */
export interface OshaCaseDto {
  id: string;
  projectId: string | null;
  projectName: string | null;
  caseNumber: string;
  employeeName: string;
  /** "Privacy case" for a privacy concern case, else the employee's name. */
  logName: string;
  jobTitle: string | null;
  occurredOn: string;
  location: string | null;
  description: string;
  outcome: OshaOutcome;
  daysAway: number;
  daysRestricted: number;
  caseType: OshaCaseType;
  privacyReason: OshaPrivacyReason | null;
  updatedAt: string;
}

export interface OshaYearDto {
  year: number;
  establishmentName: string | null;
  /** One line; joined from the parts below when they are typed. */
  establishmentAddress: string | null;
  establishmentStreet: string | null;
  establishmentCity: string | null;
  establishmentState: string | null;
  establishmentZip: string | null;
  naics: string | null;
  peakEmployees: number | null;
  averageEmployees: number | null;
  hoursWorked: number | null;
  certifiedBy: string | null;
  certifiedTitle: string | null;
  certifiedOn: string | null;
}

/** GET /osha-log?year=: one year's log, its 300A totals, dates and who keeps and files. */
export interface OshaLogDto {
  year: number;
  /** Years with a case or a saved summary, newest first (always including this one). */
  years: number[];
  companyName: string;
  cases: OshaCaseDto[];
  summary: OshaSummary;
  settings: OshaYearDto;
  coverage: OshaCoverage;
  dates: OshaDates;
  /** What the 300A still lacks before it can be certified and posted. */
  missing: string[];
  today: string;
}

/** GET /osha-log/cases/:id/incident-report: the case's OSHA 301 (src/shared/osha-301.ts). */
export interface Osha301Dto {
  caseId: string;
  /** Fields 1, 10 and 11, and what the rules need, from the case on the log. */
  caseNumber: string;
  employeeName: string;
  occurredOn: string;
  outcome: OshaOutcome;
  privacyReason: OshaPrivacyReason | null;
  /** The case's description on the log, shown beside fields 14 to 17. */
  logDescription: string;
  /** The typed fields; all blank (and `saved` false) before the first save. */
  fields: Osha301Fields;
  saved: boolean;
  updatedAt: string | null;
  /** The form's fields still blank (those that apply), as "3) Date of birth". */
  missing: string[];
  /** Names, phone numbers or SSNs typed in fields 14 to 17. */
  warnings: string[];
}

/** GET /api/orgs/:orgId/vendors: the company's subs and suppliers, grouped by company. */
export interface VendorDirectoryDto {
  groups: VendorGroup[];
  /** Companies saved under two or more spellings. */
  duplicates: number;
  /** Merging is in the Crew plan and up (with job costing); every member reads. */
  canEdit: boolean;
}

/** GET /api/orgs/:orgId/vendors/1099?year=YYYY: the year-end 1099-NEC worksheet. */
export interface Form1099Dto extends Form1099Sheet {
  /** The years the worksheet is offered for, newest first. */
  years: number[];
  /** YYYY-MM-DD, the server's date (UTC). */
  today: string;
}

/** POST /api/orgs/:orgId/vendors/merge: what was rewritten. */
export interface VendorMergeResultDto {
  into: string;
  merged: string[];
  commitments: number;
  costs: number;
  certificates: number;
  /** Bid lines on open (draft and sent) estimates renamed. */
  bidLines: number;
}

/** GET /estimates/:id/takeoff-plan: the plan kept on the estimate, or null. */
export interface EstimateTakeoffPlanDto {
  fileName: string;
  /** The plan JSON as it was chosen. */
  plan: string;
  /** ISO time it was kept or last replaced. */
  updatedAt: string;
}
