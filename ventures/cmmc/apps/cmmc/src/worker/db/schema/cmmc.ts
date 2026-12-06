// CMMC workspace tables. Every row is tenant-scoped by org_id with ON DELETE CASCADE from organization.
// The control library itself is static data (src/shared/controls); these tables hold each org's answers.

import type { AffirmationKind, CmmcStatus, Deadline } from "@shared/affirmation";
import type { AssetCategory, SpecializedType } from "@shared/assets";
import type {
  AsFound,
  AsLeft,
  CalPerformer,
  GaugeKind,
  GaugeOwner,
  GaugeStatus,
} from "@shared/calibration";
import type {
  FamilyCode,
  ImplementationStatus,
  MetExceptionKind,
  PartialCreditKey,
} from "@shared/controls";
import type { DocEventKind, DocKind, DocOrigin, DocStatus } from "@shared/document-control";
import type { ObjectiveResult, PoamStatus } from "@shared/enums";
import type { FaiApproval, FaiKind, FaiReason, FaiResult } from "@shared/first-articles";
import type { FodKind, FodResult } from "@shared/fod-log";
import type { IrAction, IrContact, IrPhase, IrTestKind } from "@shared/incident-response";
import type { Affects, ClauseAnswer, IncidentRole, TimelineEntry, Tri } from "@shared/incidents";
import type { AuditStatus, CaSource, FindingKind } from "@shared/internal-audits";
import type {
  ReviewAction,
  ReviewFacts,
  ReviewInputKey,
  ReviewOutputKey,
  ReviewStatus,
} from "@shared/management-review";
import type { Disposition, NcrSource } from "@shared/nonconforming";
import type { OnboardingKind } from "@shared/onboarding-email";
import type { DepartureKind } from "@shared/personnel";
import type { QualityStatus } from "@shared/quality";
import type { MonthlyResult, ObjectiveDirection, ObjectiveFeed } from "@shared/quality-objectives";
import type { RiskKind, RiskScope, RiskTreatment } from "@shared/risk-register";
import type { PolicyStatus } from "@shared/security-policies";
import type { ControlShare, EspData } from "@shared/service-providers";
import type { InfoFlowed, SupplierLevel, SupplierStatus } from "@shared/suppliers";
import type { Authentic, HowFound, SuspectDisposition } from "@shared/suspect-parts";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { bool, createdAt, json, ts, updatedAt } from "./_columns";
import { organization, user } from "./auth";

const orgRef = () =>
  text("org_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

/** System description used by the SSP and as the only factual input to AI drafting. */
export const orgProfile = sqliteTable("org_profile", {
  orgId: text("org_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  targetLevel: integer("target_level").notNull().default(2),
  legalName: text("legal_name").notNull().default(""),
  cageCode: text("cage_code").notNull().default(""),
  systemName: text("system_name").notNull().default(""),
  systemDescription: text("system_description").notNull().default(""),
  boundaryDescription: text("boundary_description").notNull().default(""),
  environmentDescription: text("environment_description").notNull().default(""),
  connectionsDescription: text("connections_description").notNull().default(""),
  sspUpdateFrequency: text("ssp_update_frequency").notNull().default(""),
  affirmingOfficial: text("affirming_official").notNull().default(""),
  /** The evidence file holding the network diagram of the assessment scope (Assets tab), or null. */
  networkDiagramEvidenceId: text("network_diagram_evidence_id"),
  /** Months between refresher trainings (People tab); the org's own choice, NIST sets none. */
  trainingRefreshMonths: integer("training_refresh_months").notNull().default(12),
  /** The shop's own supplier pass marks (Receiving log; @shared/supplier-receipts), in %; null = none. */
  supplierOnTimeMin: integer("supplier_on_time_min"),
  supplierAcceptedMin: integer("supplier_accepted_min"),
  /** Months between each supplier's performance review (AS9100D 8.4.1.1 c); the shop's choice. */
  supplierReviewMonths: integer("supplier_review_months").notNull().default(12),
  updatedAt: updatedAt(),
});

export const controlRecord = sqliteTable(
  "control_record",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    /** CMMC id from the library, e.g. "AC.L2-3.1.1" or "AC.L1-b.1.i". */
    controlId: text("control_id").notNull(),
    status: text("status").$type<ImplementationStatus>().notNull().default("not_assessed"),
    partialCredit: text("partial_credit").$type<PartialCreditKey>(),
    /** 32 CFR 170.24(b)(1)(i)-(ii): enduring exception or temporary deficiency (Level 2, implemented). */
    metException: text("met_exception").$type<MetExceptionKind>(),
    /** The SSP description and mitigations, or the operational plan of action. */
    metExceptionDetail: text("met_exception_detail").notNull().default(""),
    ownerUserId: text("owner_user_id").references(() => user.id, { onDelete: "set null" }),
    notes: text("notes").notNull().default(""),
    /** The accepted implementation statement (human-reviewed). Only this goes in the SSP. */
    statement: text("statement").notNull().default(""),
    statementUpdatedBy: text("statement_updated_by"),
    statementUpdatedAt: ts("statement_updated_at"),
    /** Unreviewed AI draft. Never enters the SSP until a person accepts it. */
    draftStatement: text("draft_statement"),
    draftQuestions: json<string[]>("draft_questions"),
    draftGeneratedAt: ts("draft_generated_at"),
    objectiveResults: json<Record<string, ObjectiveResult>>("objective_results"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("control_record_org_control_uq").on(t.orgId, t.controlId)],
);

export const evidence = sqliteTable(
  "evidence",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    controlId: text("control_id"),
    title: text("title").notNull(),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    /** Always `orgs/{orgId}/evidence/{id}`. */
    r2Key: text("r2_key").notNull(),
    /**
     * The SP 800-171A objectives of `control_id` this file backs ("3.1.1[a]"); null or empty for
     * the whole requirement (migration 0033).
     */
    objectiveIds: json<string[]>("objective_ids"),
    uploadedBy: text("uploaded_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("evidence_org_control_idx").on(t.orgId, t.controlId)],
);

/**
 * One evidence file serving more requirements than the one it was uploaded to: the access
 * control policy behind 3.1.1, 3.1.2 and 3.1.5, a training roster behind 3.2.1 and 3.2.2. The
 * file keeps its own `evidence.control_id`; a link adds a requirement, and unlinking never
 * deletes the file (the ISO 9001 checklist's `quality_evidence_link` works the same way).
 */
export const controlEvidenceLink = sqliteTable(
  "control_evidence_link",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    controlId: text("control_id").notNull(),
    evidenceId: text("evidence_id")
      .notNull()
      .references(() => evidence.id, { onDelete: "cascade" }),
    /** The objectives of the linked requirement this file backs; null for all of them (0033). */
    objectiveIds: json<string[]>("objective_ids"),
    linkedBy: text("linked_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("control_link_org_control_evidence_uq").on(t.orgId, t.controlId, t.evidenceId),
    index("control_link_org_evidence_idx").on(t.orgId, t.evidenceId),
  ],
);

/**
 * An artifact the shop keeps on its own systems (it holds CUI, or is too large to upload): the
 * browser hashed it and sent only the name, size and SHA-256, so the file itself never reaches
 * this workspace. It sits on the artifact hash list (32 CFR 170.17(c)(4)) beside the uploads.
 */
export const keptArtifact = sqliteTable(
  "kept_artifact",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    controlId: text("control_id"),
    title: text("title").notNull(),
    fileName: text("file_name").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    /** Where the shop keeps the file ("Engineering file server, \\fs01\cmmc"), free text. */
    keptAt: text("kept_at").notNull().default(""),
    recordedBy: text("recorded_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("kept_artifact_org_control_idx").on(t.orgId, t.controlId)],
);

export const poamItem = sqliteTable(
  "poam_item",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    controlId: text("control_id").notNull(),
    weakness: text("weakness").notNull(),
    remediation: text("remediation").notNull().default(""),
    milestones: text("milestones").notNull().default(""),
    responsible: text("responsible").notNull().default(""),
    /** YYYY-MM-DD */
    scheduledCompletion: text("scheduled_completion").notNull(),
    status: text("status").$type<PoamStatus>().notNull().default("open"),
    closedAt: ts("closed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("poam_org_idx").on(t.orgId, t.status)],
);

export const auditLog = sqliteTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    actorUserId: text("actor_user_id"),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_org_idx").on(t.orgId, t.createdAt)],
);

/**
 * What the organization's affirming official entered in SPRS (32 CFR 170.22). A record of the
 * user's own submission, never a submission: the app sends nothing to SPRS.
 */
export const affirmation = sqliteTable(
  "affirmation",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    level: integer("level").$type<1 | 2>().notNull(),
    kind: text("kind").$type<AffirmationKind>().notNull(),
    cmmcStatus: text("cmmc_status").$type<CmmcStatus>().notNull(),
    /** YYYY-MM-DD */
    cmmcStatusDate: text("cmmc_status_date").notNull(),
    /** YYYY-MM-DD: the day the affirmation was entered in SPRS. */
    affirmedOn: text("affirmed_on").notNull(),
    officialName: text("official_name").notNull(),
    officialTitle: text("official_title").notNull(),
    officialContact: text("official_contact").notNull(),
    /** Level 2: the score entered in SPRS. */
    sprsScore: integer("sprs_score"),
    /** Level 2: the score this workspace computed when the record was made. */
    workspaceScore: integer("workspace_score"),
    notes: text("notes").notNull().default(""),
    recordedBy: text("recorded_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("affirmation_org_idx").on(t.orgId, t.level, t.affirmedOn)],
);

/** The org's answer for one ISO 9001 clause (src/shared/quality). The clause list is static data. */
export const qualityClauseRecord = sqliteTable(
  "quality_clause_record",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    /** e.g. "iso9001-7.5.3" */
    clauseId: text("clause_id").notNull(),
    status: text("status").$type<QualityStatus>().notNull().default("not_assessed"),
    ownerUserId: text("owner_user_id").references(() => user.id, { onDelete: "set null" }),
    notes: text("notes").notNull().default(""),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("quality_clause_org_clause_uq").on(t.orgId, t.clauseId)],
);

/**
 * An evidence file (already uploaded, usually for a CMMC requirement) linked to an ISO clause, so one
 * training record or internal audit serves both without a second upload.
 */
export const qualityEvidenceLink = sqliteTable(
  "quality_evidence_link",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    clauseId: text("clause_id").notNull(),
    evidenceId: text("evidence_id")
      .notNull()
      .references(() => evidence.id, { onDelete: "cascade" }),
    linkedBy: text("linked_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("quality_link_org_clause_evidence_uq").on(t.orgId, t.clauseId, t.evidenceId)],
);

/**
 * A member's own email settings in one organization. No row means the defaults: the affirmation
 * reminder is on for admins and owners (it is about a legal deadline they are responsible for).
 */
export const memberNotifications = sqliteTable(
  "member_notifications",
  {
    orgId: orgRef(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    affirmationReminders: bool("affirmation_reminders").notNull().default(true),
    /** The getting-started reminder emails (services/getting-started/reminders.ts), owners only. */
    gettingStarted: bool("getting_started").notNull().default(true),
    /** The suspect parts report-date email (services/suspect-parts/reminders.ts), admins and owners. */
    suspectReminders: bool("suspect_reminders").notNull().default(true),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] })],
);

/**
 * One row per getting-started reminder (services/getting-started/reminders.ts): claimed before the
 * send so each kind goes at most once per organization, and deleted again when no one was reached.
 */
export const onboardingEmailSent = sqliteTable(
  "onboarding_email_sent",
  {
    orgId: orgRef(),
    kind: text("kind").$type<OnboardingKind>().notNull(),
    sentAt: ts("sent_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.kind] })],
);

/**
 * One row per reminder sent (services/affirmations/reminders.ts): an organization's deadline, its
 * due date and the warning stage (60 or 7 days). Inserted before the email goes out, so two
 * overlapping cron runs never send the same reminder twice. A new affirmation moves the due date,
 * which makes a new key, so the next cycle is reminded again.
 */
export const affirmationReminderSent = sqliteTable(
  "affirmation_reminder_sent",
  {
    orgId: orgRef(),
    level: integer("level").$type<1 | 2>().notNull(),
    deadlineKey: text("deadline_key").$type<Deadline["key"]>().notNull(),
    /** YYYY-MM-DD */
    due: text("due").notNull(),
    /** 60 or 7: days of warning this reminder was for. */
    stage: integer("stage").notNull(),
    sentAt: ts("sent_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.level, t.deadlineKey, t.due, t.stage] })],
);

/**
 * An organization's subscribable calendar link (services/affirmations/calendar-feed.ts): at most one
 * per organization. Only the SHA-256 of the secret token is kept, so a database read cannot rebuild
 * the link; an admin sees it once when it is made, and resetting it replaces the hash, which stops
 * the old link. Deleting the row turns the link off.
 */
export const affirmationCalendarFeed = sqliteTable(
  "affirmation_calendar_feed",
  {
    orgId: orgRef().primaryKey(),
    tokenHash: text("token_hash").notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    /** When a calendar last fetched it, at most hourly; null until the first fetch. */
    lastFetchedAt: ts("last_fetched_at"),
  },
  (t) => [uniqueIndex("affirmation_calendar_feed_token_hash").on(t.tokenHash)],
);

/**
 * The Level 2 asset inventory (32 CFR 170.19(c)): one row per asset with its scoping category.
 * Feeds the SSP's asset section and the CSV export; holds descriptions only, never CUI.
 */
export const asset = sqliteTable(
  "asset",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    name: text("name").notNull(),
    category: text("category").$type<AssetCategory>().notNull(),
    specializedType: text("specialized_type").$type<SpecializedType>(),
    /** Free text: "Laptop", "CNC mill controller", "Microsoft 365 GCC High". */
    assetType: text("asset_type").notNull().default(""),
    location: text("location").notNull().default(""),
    /** External service provider, when someone else runs it. */
    provider: text("provider").notNull().default(""),
    owner: text("owner").notNull().default(""),
    /** How it is managed (CRMA, specialized) or why it is out of scope; printed in the SSP. */
    notes: text("notes").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("asset_org_category_idx").on(t.orgId, t.category)],
);

/**
 * External service providers for a Level 2 assessment (32 CFR 170.19(c)(2)): what each holds (CUI,
 * Security Protection Data or neither), whether it is a cloud provider, where its service
 * description and customer responsibility matrix are kept, and which requirements that matrix says
 * it carries. Feeds the SSP; holds descriptions only, never CUI.
 */
export const serviceProvider = sqliteTable(
  "service_provider",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    name: text("name").notNull(),
    data: text("data").$type<EspData>().notNull(),
    isCsp: bool("is_csp").notNull().default(false),
    /** "Email and file storage", "Managed firewall and EDR monitoring". */
    services: text("services").notNull().default(""),
    /** FedRAMP Moderate authorization or equivalency evidence (a CSP holding CUI). */
    fedrampBasis: text("fedramp_basis").notNull().default(""),
    /** Where the service description is kept: a link, a file name, an evidence title. */
    serviceDescriptionRef: text("service_description_ref").notNull().default(""),
    /** Where the customer responsibility matrix is kept. */
    crmRef: text("crm_ref").notNull().default(""),
    /** The service description as an evidence file this org holds (cleared when the file is deleted). */
    serviceDescriptionEvidenceId: text("service_description_evidence_id"),
    /** The customer responsibility matrix as an evidence file this org holds. */
    crmEvidenceId: text("crm_evidence_id"),
    notes: text("notes").notNull().default(""),
    /** Level 2 requirements the CRM says the provider carries, alone or shared. */
    controls: json<ControlShare[]>("controls").notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("service_provider_org_idx").on(t.orgId)],
);

/**
 * A subcontractor or supplier the org flows FCI or CUI down to (DFARS 252.204-7021(d)(4), (f)), with
 * the CMMC status the org checked before award. Business facts only; never CUI.
 */
export const supplier = sqliteTable(
  "supplier",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    name: text("name").notNull(),
    /** "Type II anodize", "5-axis machining of housings". */
    supplies: text("supplies").notNull().default(""),
    infoFlowed: text("info_flowed").$type<InfoFlowed>().notNull(),
    cots: bool("cots").notNull().default(false),
    requiredLevel: text("required_level").$type<SupplierLevel>(),
    status: text("status").$type<SupplierStatus>(),
    statusDate: text("status_date"),
    affirmedOn: text("affirmed_on"),
    cmmcUids: text("cmmc_uids").notNull().default(""),
    clauseFlowedDown: bool("clause_flowed_down").notNull().default(false),
    /** PO or subcontract number where the clause sits. */
    subcontractRef: text("subcontract_ref").notNull().default(""),
    checkedOn: text("checked_on"),
    awardedOn: text("awarded_on"),
    /** Where the SPRS screenshot or the supplier's statement is kept. */
    evidenceRef: text("evidence_ref").notNull().default(""),
    notes: text("notes").notNull().default(""),
    /** The last periodic review of its delivery performance (AS9100D 8.4.1.1 c), and what was decided. */
    performanceReviewedOn: text("performance_reviewed_on"),
    performanceReviewNote: text("performance_review_note").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("supplier_org_idx").on(t.orgId)],
);

/**
 * The receiving log (ISO 9001 8.4, @shared/supplier-receipts): one delivery from a supplier, with the
 * date promised, the date received and the pieces rejected at receiving inspection. Deleting the
 * supplier deletes its receipts (migration 0034).
 */
export const supplierReceipt = sqliteTable(
  "supplier_receipt",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => supplier.id, { onDelete: "cascade" }),
    poRef: text("po_ref").notNull().default(""),
    item: text("item").notNull().default(""),
    dueOn: text("due_on"),
    receivedOn: text("received_on").notNull(),
    quantity: integer("quantity").notNull(),
    rejectedQty: integer("rejected_qty").notNull().default(0),
    ncrRef: text("ncr_ref").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("supplier_receipt_org_received_idx").on(t.orgId, t.receivedOn),
    index("supplier_receipt_supplier_idx").on(t.supplierId),
  ],
);

/**
 * Every periodic performance review of a supplier (ISO 9001 8.4.1 asks the shop to retain documented
 * information of its evaluations; AS9100D 8.4.1.1 c): one row per review recorded, so the history
 * survives the next one. `supplier.performance_reviewed_on` still holds the latest, for the review
 * dates. Deleting the supplier deletes its reviews (migration 0038).
 */
export const supplierReview = sqliteTable(
  "supplier_review",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => supplier.id, { onDelete: "cascade" }),
    reviewedOn: text("reviewed_on").notNull(),
    note: text("note").notNull().default(""),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("supplier_review_supplier_idx").on(t.orgId, t.supplierId, t.reviewedOn)],
);

/**
 * The suspect and counterfeit parts register (AS9100D 8.1.4, FAR 52.246-26; @shared/suspect-parts): one
 * item the shop has reason to suspect is counterfeit, from the day it became aware to the day it was
 * dealt with. The supplier is kept as written, so an item from a seller not on the Suppliers tab can be
 * recorded (migration 0036).
 */
export const suspectPart = sqliteTable(
  "suspect_part",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    ref: text("ref").notNull(),
    awareOn: text("aware_on").notNull(),
    item: text("item").notNull(),
    supplier: text("supplier").notNull().default(""),
    poRef: text("po_ref").notNull().default(""),
    lot: text("lot").notNull().default(""),
    quantity: text("quantity").notNull().default(""),
    electronic: bool("electronic").notNull().default(false),
    howFound: text("how_found").$type<HowFound>().notNull().default("receiving"),
    why: text("why").notNull(),
    quarantine: text("quarantine").notNull().default(""),
    notifiedOn: text("notified_on"),
    gidepOn: text("gidep_on"),
    noGidepReason: text("no_gidep_reason").notNull().default(""),
    instructions: text("instructions").notNull().default(""),
    authentic: text("authentic").$type<Authentic>().notNull().default("pending"),
    disposition: text("disposition").$type<SuspectDisposition>(),
    closedOn: text("closed_on"),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("suspect_part_org_aware_idx").on(t.orgId, t.awareOn),
    uniqueIndex("suspect_part_org_ref_idx").on(t.orgId, t.ref),
  ],
);

/**
 * One row per (suspect item, report date, stage) the suspect parts reminder email has claimed
 * (services/suspect-parts/reminders.ts). Inserted before any mail goes out, so overlapping runs never
 * send one twice; a changed date aware gives a new report date and so a fresh set of stages.
 */
export const suspectReminderSent = sqliteTable(
  "suspect_reminder_sent",
  {
    orgId: orgRef(),
    suspectId: text("suspect_id")
      .notNull()
      .references(() => suspectPart.id, { onDelete: "cascade" }),
    /** YYYY-MM-DD: the day aware plus 60 days, when the reminder was claimed. */
    reportBy: text("report_by").notNull(),
    /** 14, 3, or 0 once the report date has passed. */
    stage: integer("stage").notNull(),
    sentAt: ts("sent_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [primaryKey({ columns: [t.suspectId, t.reportBy, t.stage] })],
);

/**
 * The FOD log (foreign object prevention, AS9100D's addition inside ISO 9001 8.5.4; @shared/fod-log):
 * one walk, close-out inspection or tool count, or one lost tool or foreign object reported. The area
 * and the NCR number are kept as written (migration 0039).
 */
export const fodCheck = sqliteTable(
  "fod_check",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    ref: text("ref").notNull(),
    on: text("on_date").notNull(),
    kind: text("kind").$type<FodKind>().notNull().default("walk"),
    area: text("area").notNull(),
    by: text("checked_by").notNull().default(""),
    result: text("result").$type<FodResult>().notNull().default("clear"),
    what: text("what").notNull().default(""),
    partRef: text("part_ref").notNull().default(""),
    productAffected: bool("product_affected").notNull().default(false),
    action: text("action").notNull().default(""),
    ncrRef: text("ncr_ref").notNull().default(""),
    resolvedOn: text("resolved_on"),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("fod_check_org_on_idx").on(t.orgId, t.on),
    uniqueIndex("fod_check_org_ref_idx").on(t.orgId, t.ref),
  ],
);

/**
 * The risk and opportunity register (ISO 9001 6.1; NIST SP 800-171 3.11.1 on Level 2;
 * @shared/risk-register): one risk or opportunity, scored 1 to 5 for likelihood and impact before
 * and, optionally, after the action, with its treatment, action, owner and dates and when it was
 * last assessed. The corrective-action reference is kept as written (migration 0040).
 */
export const riskItem = sqliteTable(
  "risk_item",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    ref: text("ref").notNull(),
    kind: text("kind").$type<RiskKind>().notNull().default("risk"),
    scope: text("scope").$type<RiskScope>().notNull().default("quality"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    area: text("area").notNull().default(""),
    owner: text("owner").notNull().default(""),
    likelihood: integer("likelihood").notNull(),
    impact: integer("impact").notNull(),
    treatment: text("treatment").$type<RiskTreatment>().notNull().default("reduce"),
    action: text("action").notNull().default(""),
    dueOn: text("due_on"),
    doneOn: text("done_on"),
    effect: text("effect").notNull().default(""),
    residualLikelihood: integer("residual_likelihood"),
    residualImpact: integer("residual_impact"),
    assessedOn: text("assessed_on").notNull(),
    reviewMonths: integer("review_months").notNull().default(12),
    caRef: text("ca_ref").notNull().default(""),
    closedOn: text("closed_on"),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("risk_item_org_ref_idx").on(t.orgId, t.ref)],
);

/**
 * A written security policy, one per NIST SP 800-171 family (services/security-policies). `body` is
 * the current text; editing an approved policy starts the next version as a draft while the last
 * approved text (in security_policy_event) stays in force. `reviewDue` comes from the last approval
 * or "reviewed, no changes" plus `reviewMonths`, and is null until the first approval.
 */
export const securityPolicy = sqliteTable(
  "security_policy",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    family: text("family").$type<FamilyCode>().notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: text("status").$type<PolicyStatus>().notNull().default("draft"),
    /** The version number of `body`: 1 until the first approval, then one more per revision. */
    version: integer("version").notNull().default(1),
    ownerUserId: text("owner_user_id").references(() => user.id, { onDelete: "set null" }),
    reviewMonths: integer("review_months").notNull().default(12),
    /** YYYY-MM-DD of the last approval (of any version), or null. */
    approvedOn: text("approved_on"),
    approvedBy: text("approved_by").references(() => user.id, { onDelete: "set null" }),
    /** YYYY-MM-DD, or null until first approved. */
    reviewDue: text("review_due"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("security_policy_org_family_uq").on(t.orgId, t.family)],
);

/**
 * A policy's approvals and reviews, oldest first: the record an assessor asks for. An approval keeps
 * the exact text approved; a review ("reviewed, no changes") keeps none and moves the review date.
 */
export const securityPolicyEvent = sqliteTable(
  "security_policy_event",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    policyId: text("policy_id")
      .notNull()
      .references(() => securityPolicy.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"approved" | "reviewed">().notNull(),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    /** The approved text (approvals only). */
    body: text("body"),
    /** YYYY-MM-DD */
    day: text("day").notNull(),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("security_policy_event_policy_idx").on(t.orgId, t.policyId, t.createdAt)],
);

/**
 * An AI-drafted procedure for one requirement of a family's policy, kept apart from the policy text
 * until a person puts it in the editor and saves. Never read by the SSP, the documents or the policy
 * template: only the policy page shows it, labelled as a draft. One per requirement; a new draft
 * replaces the old one.
 */
export const policyProcedureDraft = sqliteTable(
  "policy_procedure_draft",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    family: text("family").$type<FamilyCode>().notNull(),
    controlId: text("control_id").notNull(),
    text: text("text").notNull(),
    questions: json<string[]>("questions").notNull(),
    generatedBy: text("generated_by").references(() => user.id, { onDelete: "set null" }),
    generatedAt: ts("generated_at").notNull(),
  },
  (t) => [uniqueIndex("policy_procedure_draft_org_control_uq").on(t.orgId, t.controlId)],
);

/**
 * People who use the systems in scope, with their training and screening dates (AT.L2-3.2.1 to
 * 3.2.3, PS.L2-3.9.1 and 3.9.2). Dates are YYYY-MM-DD text. Holds names, roles and dates only:
 * never background-check results or other sensitive personnel details.
 */
export const person = sqliteTable(
  "person",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    name: text("name").notNull(),
    jobTitle: text("job_title").notNull().default(""),
    email: text("email").notNull().default(""),
    cuiAccess: bool("cui_access").notNull().default(true),
    securityDuties: bool("security_duties").notNull().default(false),
    dutiesDescription: text("duties_description").notNull().default(""),
    screenedOn: text("screened_on"),
    /** How they were screened ("reference and background check by ..."), never the result. */
    screeningMethod: text("screening_method").notNull().default(""),
    accessGrantedOn: text("access_granted_on"),
    awarenessOn: text("awareness_on"),
    roleBasedOn: text("role_based_on"),
    insiderThreatOn: text("insider_threat_on"),
    leftOn: text("left_on"),
    departureKind: text("departure_kind").$type<DepartureKind>(),
    accessRemovedOn: text("access_removed_on"),
    notes: text("notes").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("person_org_name_idx").on(t.orgId, t.name)],
);

/**
 * A controlled document on the ISO 9001 master list (src/shared/document-control): a procedure, work
 * instruction, form or the customer drawing the shop works to. The file itself stays where the shop
 * keeps it (`location`); this row is its identity, revision and approval. `revision` is the working
 * revision (being drafted, or the one released); `releasedRevision` is the one in force, kept while
 * the next is drafted. Every release, review and withdrawal is written to controlled_document_event.
 */
export const controlledDocument = sqliteTable(
  "controlled_document",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    docNumber: text("doc_number").notNull(),
    title: text("title").notNull(),
    kind: text("kind").$type<DocKind>().notNull(),
    origin: text("origin").$type<DocOrigin>().notNull().default("internal"),
    revision: text("revision").notNull().default(""),
    status: text("status").$type<DocStatus>().notNull().default("draft"),
    releasedRevision: text("released_revision"),
    issuer: text("issuer").notNull().default(""),
    location: text("location").notNull().default(""),
    ownerUserId: text("owner_user_id").references(() => user.id, { onDelete: "set null" }),
    approvedBy: text("approved_by").references(() => user.id, { onDelete: "set null" }),
    /** YYYY-MM-DD of the release in force. */
    approvedOn: text("approved_on"),
    effectiveOn: text("effective_on"),
    /** null: no periodic review. */
    reviewMonths: integer("review_months"),
    reviewDue: text("review_due"),
    notes: text("notes").notNull().default(""),
    /**
     * The evidence file that is the controlled copy of the released revision in force, or null
     * (the copy is kept where `location` says). Set at release, or later for the revision in force.
     */
    evidenceId: text("evidence_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("controlled_document_org_number_uq").on(t.orgId, t.docNumber)],
);

/** The revision history of a controlled document: one row per release, review or withdrawal. */
export const controlledDocumentEvent = sqliteTable(
  "controlled_document_event",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    documentId: text("document_id")
      .notNull()
      .references(() => controlledDocument.id, { onDelete: "cascade" }),
    kind: text("kind").$type<DocEventKind>().notNull(),
    revision: text("revision").notNull(),
    /** What changed (a release), what was checked (a review) or why it was withdrawn. */
    summary: text("summary").notNull().default(""),
    /** The approver of a release; whoever recorded a review or withdrawal. */
    byUserId: text("by_user_id").references(() => user.id, { onDelete: "set null" }),
    /** Display name at the time, so the history still reads after the person leaves. */
    byName: text("by_name").notNull().default(""),
    on: text("on").notNull(),
    effectiveOn: text("effective_on"),
    /**
     * A release's controlled copy: the evidence file's id (null once the file is deleted) and its
     * name and SHA-256 as they were, so the history still says which file was released.
     */
    fileEvidenceId: text("file_evidence_id"),
    fileName: text("file_name"),
    fileSha256: text("file_sha256"),
    createdAt: createdAt(),
  },
  (t) => [index("controlled_document_event_doc_idx").on(t.orgId, t.documentId)],
);

/**
 * An internal audit on the ISO 9001 audit programme (clause 9.2; src/shared/internal-audits): its
 * scope by clause (`clauseIds`) or by process, the planned date and the auditor (a member, or an
 * outside auditor by name). Done audits keep their completion date and summary.
 */
export const internalAudit = sqliteTable(
  "internal_audit",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    title: text("title").notNull(),
    clauseIds: json<string[]>("clause_ids").notNull(),
    process: text("process").notNull().default(""),
    plannedOn: text("planned_on").notNull(),
    auditorUserId: text("auditor_user_id").references(() => user.id, { onDelete: "set null" }),
    /** An outside auditor's name, or the member's name when recorded, so the report still reads. */
    auditorName: text("auditor_name").notNull().default(""),
    status: text("status").$type<AuditStatus>().notNull().default("planned"),
    completedOn: text("completed_on"),
    summary: text("summary").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("internal_audit_org_idx").on(t.orgId, t.plannedOn)],
);

/** A finding an internal audit raised. A nonconformity is followed up by a corrective action. */
export const auditFinding = sqliteTable(
  "audit_finding",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    auditId: text("audit_id")
      .notNull()
      .references(() => internalAudit.id, { onDelete: "cascade" }),
    kind: text("kind").$type<FindingKind>().notNull(),
    clauseId: text("clause_id"),
    /** The requirement not met, or the observation. */
    description: text("description").notNull(),
    /** What the auditor saw: the record, the part, the conversation. */
    evidence: text("evidence").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("audit_finding_audit_idx").on(t.orgId, t.auditId)],
);

/**
 * One entry in the corrective-action log (clause 10.2): the nonconformity, the immediate correction,
 * the root cause, the action, and the check that it worked. Its stage is read from what is filled in
 * (caStage); `closedOn` is set only by an effectiveness check that found the action worked.
 */
export const correctiveAction = sqliteTable(
  "corrective_action",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    /** CA-0001, unique per org. */
    ref: text("ref").notNull(),
    source: text("source").$type<CaSource>().notNull(),
    findingId: text("finding_id").references(() => auditFinding.id, { onDelete: "set null" }),
    clauseId: text("clause_id"),
    nonconformity: text("nonconformity").notNull(),
    containment: text("containment").notNull().default(""),
    rootCause: text("root_cause").notNull().default(""),
    action: text("action").notNull().default(""),
    ownerUserId: text("owner_user_id").references(() => user.id, { onDelete: "set null" }),
    raisedOn: text("raised_on").notNull(),
    dueOn: text("due_on"),
    completedOn: text("completed_on"),
    verifyDueOn: text("verify_due_on"),
    verifiedOn: text("verified_on"),
    verifiedByName: text("verified_by_name").notNull().default(""),
    effective: bool("effective"),
    verificationNotes: text("verification_notes").notNull().default(""),
    closedOn: text("closed_on"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("corrective_action_org_ref_uq").on(t.orgId, t.ref)],
);

/**
 * A cyber incident on the register (IR.L2-3.6.1, 3.6.2; src/shared/incidents): when it was
 * discovered and reported (instants, ISO 8601 UTC), the DoD report number, whether DFARS
 * 252.204-7012 applies, the checklist ticks and a timeline. The clocks and the stage are read from
 * these fields, never stored.
 */
export const incident = sqliteTable(
  "incident",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    title: text("title").notNull(),
    clause: text("clause").$type<ClauseAnswer>().notNull().default("unsure"),
    affects: text("affects").$type<Affects>().notNull().default("unsure"),
    role: text("role").$type<IncidentRole>().notNull().default("prime"),
    higherTier: text("higher_tier").notNull().default(""),
    contractRef: text("contract_ref").notNull().default(""),
    discoveredAt: text("discovered_at").notNull(),
    reportedAt: text("reported_at"),
    reportNumber: text("report_number").notNull().default(""),
    higherTierNotifiedAt: text("higher_tier_notified_at"),
    malware: text("malware").$type<Tri>().notNull().default("unknown"),
    cloud: text("cloud").$type<Tri>().notNull().default("unknown"),
    systems: text("systems").notNull().default(""),
    summary: text("summary").notNull().default(""),
    steps: json<Record<string, boolean>>("steps").notNull(),
    timeline: json<TimelineEntry[]>("timeline").notNull(),
    /** YYYY-MM-DD handling finished, or null while open. */
    closedOn: text("closed_on"),
    lessons: text("lessons").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("incident_org_idx").on(t.orgId, t.discoveredAt)],
);

/**
 * The incident response plan (IR.L2-3.6.1, 3.6.2[c]-[d]; src/shared/incident-response): one per
 * organization. Who leads, reports on DIBNet and holds the medium assurance certificate, who is told,
 * the shop's procedure per phase, and the test interval it chose.
 */
export const incidentResponsePlan = sqliteTable("incident_response_plan", {
  orgId: text("org_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  lead: text("lead").notNull().default(""),
  deputy: text("deputy").notNull().default(""),
  dibnetReporter: text("dibnet_reporter").notNull().default(""),
  certificateHolder: text("certificate_holder").notNull().default(""),
  certificateExpires: text("certificate_expires"),
  internalOfficials: text("internal_officials").notNull().default(""),
  externalAuthorities: text("external_authorities").notNull().default(""),
  contacts: json<IrContact[]>("contacts").notNull(),
  phases: json<Partial<Record<IrPhase, string>>>("phases").notNull(),
  testIntervalMonths: integer("test_interval_months").notNull().default(12),
  approvedOn: text("approved_on"),
  approvedBy: text("approved_by").notNull().default(""),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** A test of the incident response capability (IR.L2-3.6.3): a tabletop, walkthrough or simulation. */
export const incidentResponseTest = sqliteTable(
  "incident_response_test",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    heldOn: text("held_on").notNull(),
    kind: text("kind").$type<IrTestKind>().notNull(),
    scenario: text("scenario").notNull(),
    participants: text("participants").notNull().default(""),
    phases: json<IrPhase[]>("phases").notNull(),
    findings: text("findings").notNull().default(""),
    actions: json<IrAction[]>("actions").notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("incident_response_test_org_idx").on(t.orgId, t.heldOn)],
);

/**
 * The gauge and instrument list (ISO 9001 7.1.5): one row per gauge, with its interval. Its last
 * calibration and due date are read from `gauge_calibration`, newest first.
 */
export const gauge = sqliteTable(
  "gauge",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    /** The number on its sticker or engraving, unique per org. */
    tag: text("tag").notNull(),
    description: text("description").notNull(),
    kind: text("kind").$type<GaugeKind>().notNull(),
    manufacturer: text("manufacturer").notNull().default(""),
    serial: text("serial").notNull().default(""),
    /** Range and resolution as the shop writes them ("0-1 in x 0.0001"). */
    range: text("range").notNull().default(""),
    location: text("location").notNull().default(""),
    owner: text("owner").$type<GaugeOwner>().notNull().default("company"),
    /** The machinist an employee-owned gauge belongs to, or who it is issued to. */
    assignedTo: text("assigned_to").notNull().default(""),
    status: text("status").$type<GaugeStatus>().notNull().default("active"),
    intervalMonths: integer("interval_months"),
    /** How it is calibrated: the procedure or work instruction number, or the lab's method. */
    method: text("method").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("gauge_org_tag_uq").on(t.orgId, t.tag)],
);

/**
 * One calibration of a gauge: kept, never edited, except the impact record of an out-of-tolerance
 * result, which is written once the parts it measured have been looked at.
 */
export const gaugeCalibration = sqliteTable(
  "gauge_calibration",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    gaugeId: text("gauge_id")
      .notNull()
      .references(() => gauge.id, { onDelete: "cascade" }),
    calibratedOn: text("calibrated_on").notNull(),
    performer: text("performer").$type<CalPerformer>().notNull(),
    performedBy: text("performed_by").notNull(),
    asFound: text("as_found").$type<AsFound>().notNull(),
    asLeft: text("as_left").$type<AsLeft>().notNull(),
    /** The readings, as found and as left, in the shop's own words or the lab's. */
    readings: text("readings").notNull().default(""),
    certificateNo: text("certificate_no").notNull().default(""),
    traceability: text("traceability").notNull().default(""),
    /** The interval that applied and the due date it gave, kept as recorded. */
    intervalMonths: integer("interval_months"),
    dueOn: text("due_on"),
    /** The certificate file, held as evidence; its name and hash stay if the file is deleted. */
    evidenceId: text("evidence_id").references(() => evidence.id, { onDelete: "set null" }),
    fileName: text("file_name"),
    fileSha256: text("file_sha256"),
    /** Out of tolerance: what was measured with it since the last good calibration, and what was done. */
    impact: text("impact").notNull().default(""),
    impactOn: text("impact_on"),
    /** A corrective action raised for it (CA-0007), as text so either record can be deleted. */
    correctiveActionRef: text("corrective_action_ref").notNull().default(""),
    recordedBy: text("recorded_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("gauge_calibration_gauge_idx").on(t.orgId, t.gaugeId, t.calibratedOn)],
);

/**
 * An ISO 9001 management review (clause 9.3; src/shared/management-review): the meeting, the period
 * it looked at, who took part, the notes on each input, the decisions and the actions. While a draft,
 * the figures for each input are worked out from the records when read; finalising keeps them as
 * they stood (`facts`), so the minutes do not change when a record does. After that, only an action's
 * done date is written.
 */
export const managementReview = sqliteTable(
  "management_review",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    heldOn: text("held_on").notNull(),
    periodFrom: text("period_from").notNull(),
    periodTo: text("period_to").notNull(),
    attendees: text("attendees").notNull().default(""),
    status: text("status").$type<ReviewStatus>().notNull().default("draft"),
    inputs: json<Partial<Record<ReviewInputKey, string>>>("inputs").notNull(),
    outputs: json<Partial<Record<ReviewOutputKey, string>>>("outputs").notNull(),
    actions: json<ReviewAction[]>("actions").notNull(),
    facts: json<ReviewFacts>("facts"),
    nextReviewOn: text("next_review_on"),
    finalisedOn: text("finalised_on"),
    finalisedBy: text("finalised_by").references(() => user.id, { onDelete: "set null" }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("management_review_org_idx").on(t.orgId, t.heldOn)],
);

/** ISO 9001 6.2 quality objectives: the register, with a result per month kept as JSON. */
export const qualityObjective = sqliteTable(
  "quality_objective",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    title: text("title").notNull(),
    measure: text("measure").notNull().default(""),
    unit: text("unit").notNull().default(""),
    direction: text("direction").$type<ObjectiveDirection>().notNull(),
    target: real("target").notNull(),
    owner: text("owner").notNull().default(""),
    startMonth: text("start_month").notNull(),
    retiredOn: text("retired_on"),
    /** "manual" (typed in) or an NCR-log figure the results fill from (migration 0032). */
    feed: text("feed").$type<ObjectiveFeed>().notNull().default("manual"),
    results: json<MonthlyResult[]>("results").notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("quality_objective_org_idx").on(t.orgId)],
);

/** Nonconforming parts (ISO 9001 8.7): one NCR per batch of bad pieces found, with its disposition. */
export const nonconformingReport = sqliteTable(
  "nonconforming_report",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    ref: text("ref").notNull(),
    foundOn: text("found_on").notNull(),
    source: text("source").$type<NcrSource>().notNull(),
    partNumber: text("part_number").notNull().default(""),
    partRev: text("part_rev").notNull().default(""),
    jobRef: text("job_ref").notNull().default(""),
    customer: text("customer").notNull().default(""),
    supplier: text("supplier").notNull().default(""),
    quantity: integer("quantity").notNull(),
    description: text("description").notNull(),
    containment: text("containment").notNull().default(""),
    disposition: text("disposition").$type<Disposition>(),
    dispositionBy: text("disposition_by").notNull().default(""),
    dispositionOn: text("disposition_on"),
    customerApproval: text("customer_approval").notNull().default(""),
    dispositionNotes: text("disposition_notes").notNull().default(""),
    reinspectedOn: text("reinspected_on"),
    reinspectedBy: text("reinspected_by").notNull().default(""),
    closedOn: text("closed_on"),
    correctiveActionRef: text("corrective_action_ref").notNull().default(""),
    /** The shop's own cost of the nonconformity, in cents of its currency; null when not recorded. */
    costCents: integer("cost_cents"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("nonconforming_report_org_ref_uq").on(t.orgId, t.ref),
    index("nonconforming_report_org_found_idx").on(t.orgId, t.foundOn),
  ],
);

/**
 * The first article inspection log (AS9100D 8.5.1.3; @shared/first-articles): one first article the
 * shop ran, by part number and drawing revision, why it was run, full or partial, the result and the
 * customer's answer. The report itself stays where the shop makes it (migration 0037).
 */
export const firstArticle = sqliteTable(
  "first_article",
  {
    id: text("id").primaryKey(),
    orgId: orgRef(),
    ref: text("ref").notNull(),
    partNumber: text("part_number").notNull(),
    partName: text("part_name").notNull().default(""),
    revision: text("revision").notNull(),
    serial: text("serial").notNull().default(""),
    customer: text("customer").notNull().default(""),
    jobRef: text("job_ref").notNull().default(""),
    kind: text("kind").$type<FaiKind>().notNull().default("full"),
    reason: text("reason").$type<FaiReason>().notNull().default("new_part"),
    basedOn: text("based_on").notNull().default(""),
    startedOn: text("started_on").notNull(),
    completedOn: text("completed_on"),
    characteristics: integer("characteristics"),
    rejectedCount: integer("rejected_count").notNull().default(0),
    result: text("result").$type<FaiResult>().notNull().default("open"),
    ncrRef: text("ncr_ref").notNull().default(""),
    approval: text("approval").$type<FaiApproval>().notNull().default("not_required"),
    approvedOn: text("approved_on"),
    inspector: text("inspector").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("first_article_org_part_idx").on(t.orgId, t.partNumber, t.revision),
    uniqueIndex("first_article_org_ref_idx").on(t.orgId, t.ref),
  ],
);
