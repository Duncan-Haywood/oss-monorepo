// Rate card editor: shop settings (markups, minimums, quote defaults), machines, materials, finishing.

import type {
  CutSpeedDto,
  DrillFeedDto,
  FinishingOpDto,
  MachineDto,
  MaterialDto,
  MaterialPriceHistoryDto,
  MaterialPriceImpactDto,
  RateCardDto,
  RemovalRateDto,
  ShopSettingsDto,
  WorkOrderPreviewDto,
} from "@shared/api";
import { defaultFalloutBpsFromText } from "@shared/costing";
import { CURRENCY_NAMES, SHOP_CURRENCIES } from "@shared/currency";
import { isCuttingMachine } from "@shared/cut-speed-import";
import { isDrillingMachine, MACHINE_KINDS, ROUGHING_MACHINE_KINDS } from "@shared/enums";
import {
  FOLLOW_UP_PLACEHOLDER_HELP,
  FOLLOW_UP_PLACEHOLDERS,
  followUpTemplateError,
  MAX_FOLLOW_UP_TEMPLATE,
} from "@shared/follow-up-template";
import { type BarSetup, blankCheckText } from "@shared/material-bar-setup";
import {
  ageText,
  effectivePrice,
  exactMoneyText,
  isPriceStale,
  keptPrice,
  priceAgeDays,
  priceChangeText,
  priceListText,
  priceText,
  priceUnit,
} from "@shared/material-price";
import { moveText, PRICE_IMPACT_THRESHOLDS } from "@shared/material-price-impact";
import { quoteLabel } from "@shared/quote-label";
import { SAMPLE_RATE_WORDS } from "@shared/sample-rate-card";
import { knownTimeZones } from "@shared/time-zone";
import { FIRST_WORK_ORDER } from "@shared/work-order";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, useEffect, useState } from "react";
import { Badge, Button, Card, ErrorText, Field, Input, Select, Textarea } from "../components/ui";
import {
  api,
  cur,
  fromCents,
  money,
  moneyCurrency,
  orgApi,
  parseQuantities,
  pct,
  queryClient,
  toCents,
} from "../lib/api";
import { canAdmin, useOrg, useOrgId } from "./layout";
import { QuickBooksCard } from "./quickbooks";
import { RateCardImport } from "./rate-card-import";

const useRateCard = (orgId: string) =>
  useQuery({
    queryKey: ["rate-card", orgId],
    queryFn: () => api<RateCardDto>(orgApi(orgId, "/rate-card")),
  });

function useSave<T>(orgId: string, fn: (body: T) => Promise<unknown>, onDone?: () => void) {
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      onDone?.();
      void queryClient.invalidateQueries({ queryKey: ["rate-card", orgId] });
      void queryClient.invalidateQueries({ queryKey: ["org", orgId] });
    },
  });
}

export function RateCardPage() {
  const orgId = useOrgId();
  const card = useRateCard(orgId);
  const org = useOrg(orgId);
  const admin = canAdmin(org.data?.role);
  if (!card.data) return <ErrorText error={card.error} />;
  return (
    <div className="flex flex-col gap-4">
      {!admin && (
        <p className="text-sm text-stone-600">Only owners and admins can change the rate card.</p>
      )}
      {/* Keyed by the saved values: a spreadsheet import changes them under the form, which must
          not keep (and save back) the values it opened with. */}
      <SettingsCard
        key={JSON.stringify(card.data.settings)}
        orgId={orgId}
        settings={card.data.settings}
        admin={admin}
      />
      <SampleRateCard orgId={orgId} card={card.data} admin={admin} />
      {admin && <RateCardImport orgId={orgId} card={card.data} />}
      <MachinesCard orgId={orgId} rows={card.data.machines} admin={admin} />
      <MaterialsCard
        orgId={orgId}
        rows={card.data.materials}
        admin={admin}
        maxAgeDays={card.data.settings.materialPriceMaxAgeDays}
      />
      <CutSpeedsCard
        orgId={orgId}
        rows={card.data.cutSpeeds}
        machines={card.data.machines}
        materials={card.data.materials}
        admin={admin}
      />
      <RemovalRatesCard
        orgId={orgId}
        rows={card.data.removalRates}
        machines={card.data.machines}
        materials={card.data.materials}
        admin={admin}
      />
      <DrillFeedsCard
        orgId={orgId}
        rows={card.data.drillFeeds}
        machines={card.data.machines}
        materials={card.data.materials}
        admin={admin}
      />
      <FinishingCard orgId={orgId} rows={card.data.finishingOps} admin={admin} />
      <QuickBooksCard orgId={orgId} admin={admin} />
    </div>
  );
}

/** A row that still carries a sample rate (shared/sample-rate-card.ts). */
function SampleBadge({ row }: { row: { isSample?: boolean; active: boolean } }) {
  if (!row.isSample || !row.active) return null;
  return <Badge tone="amber">sample rate</Badge>;
}

/**
 * The sample rate card (services/ratecard/sample.ts): offered to an admin while the card has no
 * active machine or material, then a notice while any active row still carries a sample rate, with
 * a way to retire what is left of it.
 */
function SampleRateCard({
  orgId,
  card,
  admin,
}: {
  orgId: string;
  card: RateCardDto;
  admin: boolean;
}) {
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["rate-card", orgId] });
    await queryClient.invalidateQueries({ queryKey: ["rfq", orgId] });
  };
  const add = useMutation({
    mutationFn: () => api(orgApi(orgId, "/rate-card/sample"), { method: "POST" }),
    onSuccess: invalidate,
  });
  const retire = useMutation({
    mutationFn: () => api(orgApi(orgId, "/rate-card/sample"), { method: "DELETE" }),
    onSuccess: invalidate,
  });
  const empty = !card.machines.some((m) => m.active) && !card.materials.some((m) => m.active);
  const samples = [...card.machines, ...card.materials, ...card.finishingOps].filter(
    (r) => r.active && r.isSample,
  );
  if (empty && admin) {
    return (
      <Card title="Start from a sample rate card" className="border-sky-200 bg-sky-50">
        <div data-testid="sample-rate-card-offer" className="flex flex-col gap-2 text-sm">
          <p>
            A quote is priced only from your rate card, and yours is empty. Add a sample to start
            from: a 3-axis mill and a lathe, 6061-T6 aluminum plate and 303 stainless bar, clear
            anodize and passivation (what the sample RFQ asks for). Its rates are{" "}
            {SAMPLE_RATE_WORDS}, and each row says so until you edit it.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              data-testid="add-sample-rate-card"
              disabled={add.isPending}
              onClick={() => add.mutate()}
            >
              {add.isPending ? "Adding…" : "Add the sample rate card"}
            </Button>
            <span className="text-stone-600">or add your own machines and materials below.</span>
          </div>
          <ErrorText error={add.error} />
        </div>
      </Card>
    );
  }
  if (samples.length === 0) return null;
  return (
    <div
      role="note"
      data-testid="sample-rate-card-notice"
      className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
    >
      <p className="font-medium">
        {samples.length === 1 ? "1 row carries" : `${samples.length} rows carry`} a sample rate.
      </p>
      <p className="mt-1">
        Sample rates are {SAMPLE_RATE_WORDS}. Edit each row to your shop's rate (an edited row
        becomes yours), or retire the ones you do not use. Quote lines priced with one say so.
      </p>
      {admin && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            disabled={retire.isPending}
            onClick={() => {
              if (
                window.confirm(
                  `Retire ${samples.length === 1 ? "the sample row" : `the ${samples.length} sample rows`}?`,
                )
              )
                retire.mutate();
            }}
          >
            {retire.isPending ? "Retiring…" : "Retire the sample rows"}
          </Button>
          <ErrorText error={retire.error} />
        </div>
      )}
    </div>
  );
}

function SettingsCard({
  orgId,
  settings,
  admin,
}: {
  orgId: string;
  settings: ShopSettingsDto;
  admin: boolean;
}) {
  const [f, setF] = useState({
    displayName: settings.displayName,
    addressLines: settings.addressLines.join("\n"),
    phone: settings.phone ?? "",
    email: settings.email ?? "",
    labor: String(settings.laborMarkupBps / 100),
    material: String(settings.materialMarkupBps / 100),
    outside: String(settings.outsideServiceMarkupBps / 100),
    minimum: fromCents(settings.minimumLineCents),
    quantities: settings.defaultQuantities.join(", "),
    fallout: settings.defaultFalloutBps ? String(settings.defaultFalloutBps / 100) : "",
    validDays: String(settings.quoteValidDays),
    lead: settings.defaultLeadTimeText ?? "",
    terms: settings.quoteTerms ?? "",
    signature: settings.emailSignature ?? "",
    followUp: settings.followUpTemplate ?? "",
    followUpLater: settings.followUpLaterTemplate ?? "",
    timeZone: settings.timeZone ?? "",
    currency: settings.currency ?? "",
    priceAge:
      settings.materialPriceMaxAgeDays === null ? "" : String(settings.materialPriceMaxAgeDays),
    woPrefix: settings.workOrderPrefix ?? "",
    woStart: settings.workOrderStart ?? "",
  });
  const [prefill, setPrefill] = useState(settings.prefillRepeatParts);
  const followUpError = followUpTemplateError(f.followUp);
  const followUpLaterError = followUpTemplateError(f.followUpLater);
  const [zones] = useState(knownTimeZones);
  const [browserZone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch {
      return null;
    }
  });
  const save = useSave(orgId, () =>
    api(orgApi(orgId, "/settings"), {
      method: "PATCH",
      body: {
        displayName: f.displayName,
        addressLines: f.addressLines
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        phone: f.phone.trim() || null,
        email: f.email.trim() || null,
        laborMarkupBps: Math.round(Number(f.labor) * 100),
        materialMarkupBps: Math.round(Number(f.material) * 100),
        outsideServiceMarkupBps: Math.round(Number(f.outside) * 100),
        minimumLineCents: toCents(f.minimum) ?? 0,
        defaultQuantities: parseQuantities(f.quantities),
        // Blank or 0 is no default; text the box cannot read is sent as typed, so the save is
        // refused (400) instead of silently clearing the default.
        defaultFalloutBps:
          defaultFalloutBpsFromText(f.fallout) === "invalid"
            ? f.fallout
            : defaultFalloutBpsFromText(f.fallout),
        quoteValidDays: Number(f.validDays),
        defaultLeadTimeText: f.lead.trim() || null,
        quoteTerms: f.terms.trim() || null,
        emailSignature: f.signature.trim() || null,
        followUpTemplate: f.followUp.trim() || null,
        followUpLaterTemplate: f.followUpLater.trim() || null,
        prefillRepeatParts: prefill,
        timeZone: f.timeZone.trim() || null,
        currency: f.currency || null,
        // Blank or 0 turns the stale-price warning off.
        materialPriceMaxAgeDays: Number(f.priceAge) > 0 ? Math.round(Number(f.priceAge)) : null,
        // Sent as typed: the server trims, and refuses what it cannot number (400).
        workOrderPrefix: f.woPrefix.trim() || null,
        workOrderStart: f.woStart.trim() || null,
      },
    }),
  );
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <Card
      title="Shop and pricing rules"
      actions={
        admin && (
          <Button onClick={() => save.mutate(undefined)} disabled={save.isPending}>
            Save
          </Button>
        )
      }
    >
      <fieldset disabled={!admin} className="grid gap-3 md:grid-cols-3">
        <Field label="Shop name (on quotes)">
          <Input value={f.displayName} onChange={set("displayName")} />
        </Field>
        <Field label="Phone">
          <Input value={f.phone} onChange={set("phone")} />
        </Field>
        <Field label="Email">
          <Input value={f.email} onChange={set("email")} />
        </Field>
        <Field label="Address (one line each)">
          <Textarea rows={2} value={f.addressLines} onChange={set("addressLines")} />
        </Field>
        <Field label="Labor markup %" hint="On setup and run time">
          <Input inputMode="decimal" value={f.labor} onChange={set("labor")} />
        </Field>
        <Field label="Material markup %" hint="Also applies to purchased extras">
          <Input inputMode="decimal" value={f.material} onChange={set("material")} />
        </Field>
        <Field label="Outside service markup %" hint="Anodize, plating, heat treat">
          <Input inputMode="decimal" value={f.outside} onChange={set("outside")} />
        </Field>
        <Field label={`Line minimum ${cur()}`}>
          <Input inputMode="decimal" value={f.minimum} onChange={set("minimum")} />
        </Field>
        <Field label="Default quantity breaks">
          <Input value={f.quantities} onChange={set("quantities")} />
        </Field>
        <Field
          label="Default fallout %"
          hint="Parts expected to scrap in process. Every new quote line starts with it (change it per line); run time, finishing and material are priced on the starts. Blank is none."
        >
          <Input
            inputMode="decimal"
            placeholder="e.g. 3"
            value={f.fallout}
            onChange={set("fallout")}
          />
        </Field>
        <Field label="Quote valid (days)">
          <Input inputMode="numeric" value={f.validDays} onChange={set("validDays")} />
        </Field>
        <Field
          label="Material price limit (days)"
          hint="A draft quote warns when a material's price on this card is older than this. Blank turns it off."
        >
          <Input inputMode="numeric" value={f.priceAge} onChange={set("priceAge")} />
        </Field>
        <Field
          label="Work order prefix"
          hint={`Printed before each new job's number on the traveler and packing slip. Blank is none; e.g. WO-, or 26- for this year's jobs. A number typed when the quote is won is kept as typed.`}
        >
          <Input placeholder="e.g. WO-" value={f.woPrefix} onChange={set("woPrefix")} />
        </Field>
        <Field
          label="Count work orders from"
          hint={`New jobs are numbered ${f.woPrefix.trim()}${f.woStart.trim() || FIRST_WORK_ORDER} or one past your highest ${f.woPrefix.trim() ? `${f.woPrefix.trim()} ` : ""}number, whichever is higher. Leading zeros set the width (0001).`}
        >
          <Input
            inputMode="numeric"
            placeholder={String(FIRST_WORK_ORDER)}
            value={f.woStart}
            onChange={set("woStart")}
          />
          <NextWorkOrder
            orgId={orgId}
            prefix={f.woPrefix}
            start={f.woStart}
            saved={
              f.woPrefix.trim() === (settings.workOrderPrefix ?? "") &&
              f.woStart.trim() === (settings.workOrderStart ?? "")
            }
          />
        </Field>
        <Field label="Default lead time">
          <Input placeholder="e.g. 3-4 weeks ARO" value={f.lead} onChange={set("lead")} />
        </Field>
        <Field label="Terms (printed on quotes)">
          <Textarea rows={2} value={f.terms} onChange={set("terms")} />
        </Field>
        <Field
          label="Email signature"
          hint="Under the estimator's message on every quote email: shop name, address, phone, certifications"
        >
          <Textarea
            rows={3}
            maxLength={1000}
            placeholder={"Acme Machine LLC\n12 Mill Rd, Dayton OH\nAS9100D certified"}
            value={f.signature}
            onChange={set("signature")}
          />
        </Field>
        <Field
          label="Follow-up email template"
          hint={`The first follow-up email on a quote starts from this instead of the built-in draft (later ones too, unless the next box is filled); the estimator still edits it before sending. Blank keeps the draft. Placeholders: ${FOLLOW_UP_PLACEHOLDERS.map((p) => `{${p}} ${FOLLOW_UP_PLACEHOLDER_HELP[p]}`).join("; ")}.`}
        >
          <Textarea
            rows={5}
            maxLength={MAX_FOLLOW_UP_TEMPLATE}
            placeholder={
              "Hello {contact},\n\nChecking in on quote {quote}, sent {sent}. Any questions on material or lead time?\n\nThanks,\n{sender}"
            }
            value={f.followUp}
            onChange={set("followUp")}
          />
          {followUpError && <p className="text-sm text-red-700">{followUpError}</p>}
        </Field>
        <Field
          label="Later follow-up email template"
          hint="The second and later follow-up emails on a quote start from this, so the second chase does not repeat the first word for word. Blank uses the template above, or the built-in “checking in again” draft. Same placeholders."
        >
          <Textarea
            rows={4}
            maxLength={MAX_FOLLOW_UP_TEMPLATE}
            placeholder={
              "Hello {contact},\n\nFollowing up again on quote {quote} from {sent}. If the job went elsewhere, a one-line reply helps us quote better next time.\n\nThanks,\n{sender}"
            }
            value={f.followUpLater}
            onChange={set("followUpLater")}
          />
          {followUpLaterError && <p className="text-sm text-red-700">{followUpLaterError}</p>}
        </Field>
        <Field
          label="Time zone"
          hint="Quote dates, valid-until days, expiry, win/loss months and CSV dates follow this calendar. Blank is UTC."
        >
          <Input
            list="shop-time-zones"
            placeholder={browserZone ? `e.g. ${browserZone}` : "e.g. America/Chicago"}
            value={f.timeZone}
            onChange={set("timeZone")}
          />
          <datalist id="shop-time-zones">
            {zones.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
          {admin && browserZone && f.timeZone !== browserZone && (
            <button
              type="button"
              className="mt-1 text-xs text-stone-600 underline"
              onClick={() => setF({ ...f, timeZone: browserZone })}
            >
              Use this computer's ({browserZone})
            </button>
          )}
        </Field>
        <Field
          label="Currency"
          hint="Every price on the rate card, quotes, PDFs and emails prints in it. Changing it relabels amounts; it does not convert them."
        >
          <Select value={f.currency} onChange={set("currency")} aria-label="Currency">
            <option value="">US dollar (USD), not stated on quotes</option>
            {SHOP_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {CURRENCY_NAMES[c]} ({c})
              </option>
            ))}
          </Select>
        </Field>
        <label className="flex items-start gap-2 text-sm md:col-span-3">
          <input
            type="checkbox"
            className="mt-1"
            checked={prefill}
            onChange={(e) => setPrefill(e.target.checked)}
          />
          <span>
            <span className="font-medium">Pre-fill repeat parts.</span> A new quote from an RFQ
            starts each part you have won before (same part number and revision) from the last won
            quote's material, operations and finishing, with the RFQ's quantities, priced from
            today's rates. The line says which quote it came from.
          </span>
        </label>
      </fieldset>
      <ErrorText error={save.error} />
      <LogoField orgId={orgId} hasLogo={settings.hasLogo} admin={admin} />
    </Card>
  );
}

/** The logo printed at the top left of every quote PDF (services/ratecard/logo.ts). */
function LogoField({ orgId, hasLogo, admin }: { orgId: string; hasLogo: boolean; admin: boolean }) {
  // Bumped after each change so the preview fetches the new file, not the browser's copy.
  const [version, setVersion] = useState(0);
  const upload = useSave(
    orgId,
    (file: File) => api(orgApi(orgId, "/settings/logo"), { method: "PUT", body: file }),
    () => setVersion((v) => v + 1),
  );
  const remove = useSave(
    orgId,
    () => api(orgApi(orgId, "/settings/logo"), { method: "DELETE" }),
    () => setVersion((v) => v + 1),
  );
  return (
    <div className="mt-4 border-t border-stone-200 pt-4">
      <p className="text-sm font-medium">Logo on quotes</p>
      <p className="text-xs text-stone-600">
        PNG or JPEG, at most 1 MB. It prints at the top left of every quote PDF, above the shop
        name, up to 2.5 x 0.75 in. Quotes already sent keep the PDF they were sent with.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {hasLogo ? (
          <img
            src={`${orgApi(orgId, "/settings/logo")}?v=${version}`}
            alt="Shop logo as it prints on quotes"
            className="max-h-[54px] max-w-[180px] border border-stone-200 bg-white object-contain p-1"
          />
        ) : (
          <span className="text-sm text-stone-500">No logo: quotes print the shop name alone.</span>
        )}
        {admin && (
          <>
            <label className="cursor-pointer text-sm underline">
              {hasLogo ? "Replace logo" : "Upload logo"}
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="sr-only"
                disabled={upload.isPending}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) upload.mutate(file);
                }}
              />
            </label>
            {hasLogo && (
              <Button
                variant="ghost"
                onClick={() => remove.mutate(undefined)}
                disabled={remove.isPending}
              >
                Remove logo
              </Button>
            )}
          </>
        )}
      </div>
      <ErrorText error={upload.error ?? remove.error} />
    </div>
  );
}

function RetireButton({ orgId, kind, id }: { orgId: string; kind: string; id: string }) {
  const retire = useSave(orgId, () =>
    api(orgApi(orgId, `/rate-card/${kind}/${id}`), { method: "DELETE" }),
  );
  return (
    <Button variant="ghost" onClick={() => retire.mutate(undefined)}>
      Retire
    </Button>
  );
}

/** The rates a machine contributes to CAD suggestions, as one short line. */
function cadRates(m: MachineDto): string {
  return [
    m.removalRateIn3PerMin && `${m.removalRateIn3PerMin} in³/min`,
    m.cutSpeedInPerMin && `${m.cutSpeedInPerMin} in/min cut`,
    m.pierceSeconds && `${m.pierceSeconds} s pierce`,
    m.secondsPerBend && `${m.secondsPerBend} s/bend`,
    m.secondsPerHole && `${m.secondsPerHole} s/hole`,
    m.drillFeedInPerMin && `${m.drillFeedInPerMin} in/min drill`,
    m.secondsPerTappedHole && `${m.secondsPerTappedHole} s/tap`,
    m.peckDepthDiameters &&
      m.secondsPerPeck &&
      `peck ${m.peckDepthDiameters}×D at ${m.secondsPerPeck} s`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function MachinesCard({
  orgId,
  rows,
  admin,
}: {
  orgId: string;
  rows: MachineDto[];
  admin: boolean;
}) {
  const blank = {
    name: "",
    kind: "mill_3axis",
    rate: "",
    setupRate: "",
    setupMin: "",
    mrr: "",
    cutSpeed: "",
    pierce: "",
    bend: "",
    hole: "",
    drillFeed: "",
    tap: "",
    peckD: "",
    peckS: "",
  };
  const positive = (v: string) => (Number(v) > 0 ? Number(v) : null);
  const [f, setF] = useState(blank);
  const add = useSave(
    orgId,
    () =>
      api(orgApi(orgId, "/rate-card/machines"), {
        method: "POST",
        body: {
          name: f.name,
          kind: f.kind,
          hourlyRateCents: toCents(f.rate) ?? 0,
          setupRateCents: toCents(f.setupRate),
          defaultSetupMinutes: Number(f.setupMin) || 0,
          removalRateIn3PerMin: positive(f.mrr),
          cutSpeedInPerMin: positive(f.cutSpeed),
          pierceSeconds: positive(f.pierce),
          secondsPerBend: positive(f.bend),
          secondsPerHole: positive(f.hole),
          drillFeedInPerMin: positive(f.drillFeed),
          secondsPerTappedHole: positive(f.tap),
          peckDepthDiameters: positive(f.peckD),
          secondsPerPeck: positive(f.peckS),
        },
      }),
    () => setF(blank),
  );
  return (
    <Card title="Machines and work centers">
      <div className="mb-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-stone-500">
            <tr>
              <th>Name</th>
              <th>Kind</th>
              <th className="text-right">{cur()}/h</th>
              <th className="text-right">Setup {cur()}/h</th>
              <th className="text-right">Default setup</th>
              <th className="text-right" title="Used to suggest operations from CAD files">
                CAD rates
              </th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr
                key={m.id}
                className={
                  m.active
                    ? "border-t border-stone-100"
                    : "border-t border-stone-100 text-stone-400"
                }
              >
                <td className="py-1">
                  {m.name} {!m.active && <Badge>retired</Badge>} <SampleBadge row={m} />
                </td>
                <td>{m.kind}</td>
                <td className="text-right">{money(m.hourlyRateCents)}</td>
                <td className="text-right">
                  {m.setupRateCents == null ? "same" : money(m.setupRateCents)}
                </td>
                <td className="text-right">{m.defaultSetupMinutes} min</td>
                <td className="text-right text-stone-500">{cadRates(m) || "none"}</td>
                <td className="text-right">
                  {admin && m.active && <RetireButton orgId={orgId} kind="machines" id={m.id} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {admin && (
        <form
          className="grid items-end gap-2 md:grid-cols-5"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate(undefined);
          }}
        >
          <Field label="Name">
            <Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Kind">
            <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              {MACHINE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={`${cur()}/hour`}>
            <Input
              required
              inputMode="decimal"
              value={f.rate}
              onChange={(e) => setF({ ...f, rate: e.target.value })}
            />
          </Field>
          <Field label={`Setup ${cur()}/h`} hint="Blank = same">
            <Input
              inputMode="decimal"
              value={f.setupRate}
              onChange={(e) => setF({ ...f, setupRate: e.target.value })}
            />
          </Field>
          <Field label="Setup min">
            <Input
              inputMode="numeric"
              value={f.setupMin}
              onChange={(e) => setF({ ...f, setupMin: e.target.value })}
            />
          </Field>
          <Field label="Roughing in³/min" hint="Optional">
            <Input
              inputMode="decimal"
              value={f.mrr}
              onChange={(e) => setF({ ...f, mrr: e.target.value })}
            />
          </Field>
          <Field label="Cut speed in/min" hint="Laser, waterjet, plasma">
            <Input
              inputMode="decimal"
              value={f.cutSpeed}
              onChange={(e) => setF({ ...f, cutSpeed: e.target.value })}
            />
          </Field>
          <Field label="Pierce seconds" hint="Optional">
            <Input
              inputMode="decimal"
              value={f.pierce}
              onChange={(e) => setF({ ...f, pierce: e.target.value })}
            />
          </Field>
          <Field label="Seconds per bend" hint="Press brake">
            <Input
              inputMode="decimal"
              value={f.bend}
              onChange={(e) => setF({ ...f, bend: e.target.value })}
            />
          </Field>
          <Field label="Seconds per hole" hint="Drill: position, drill, retract">
            <Input
              inputMode="decimal"
              value={f.hole}
              onChange={(e) => setF({ ...f, hole: e.target.value })}
            />
          </Field>
          <Field label="Drill feed in/min" hint="Drill: penetration rate, times each hole's depth">
            <Input
              inputMode="decimal"
              value={f.drillFeed}
              onChange={(e) => setF({ ...f, drillFeed: e.target.value })}
            />
          </Field>
          <Field label="Seconds per tapped hole" hint="Tap: in and reverse out, per threaded hole">
            <Input
              inputMode="decimal"
              value={f.tap}
              onChange={(e) => setF({ ...f, tap: e.target.value })}
            />
          </Field>
          <Field
            label="Peck depth ×D"
            hint="Drill: each peck's depth in drill diameters (deep holes)"
          >
            <Input
              inputMode="decimal"
              value={f.peckD}
              onChange={(e) => setF({ ...f, peckD: e.target.value })}
            />
          </Field>
          <Field
            label="Seconds per peck"
            hint="Drill: one retract to clear chips and back to depth"
          >
            <Input
              inputMode="decimal"
              value={f.peckS}
              onChange={(e) => setF({ ...f, peckS: e.target.value })}
            />
          </Field>
          <Button type="submit" disabled={add.isPending}>
            Add machine
          </Button>
        </form>
      )}
      <ErrorText error={add.error} />
    </Card>
  );
}

/** Machines that cut sheet from a DXF flat pattern (the server checks the same). */
const isCutter = isCuttingMachine;

/**
 * Cut speed per material and thickness: a cutting machine's speed on one material row. A DXF
 * part quoted in that material is timed at this speed instead of the machine's single default, and
 * when only one machine has a speed for the material, that machine gets the suggested cut.
 */
function CutSpeedsCard({
  orgId,
  rows,
  machines,
  materials,
  admin,
}: {
  orgId: string;
  rows: CutSpeedDto[];
  machines: MachineDto[];
  materials: MaterialDto[];
  admin: boolean;
}) {
  const cutters = machines.filter((m) => m.active && isCutter(m));
  const sheets = materials.filter((m) => m.active);
  const blank = { machineId: "", materialId: "", speed: "", pierce: "" };
  const [f, setF] = useState(blank);
  const machineId = f.machineId || cutters[0]?.id || "";
  const materialId = f.materialId || sheets[0]?.id || "";
  const save = useSave(
    orgId,
    () =>
      api(orgApi(orgId, "/rate-card/cut-speeds"), {
        method: "PUT",
        body: {
          machineId,
          materialId,
          cutSpeedInPerMin: Number(f.speed),
          pierceSeconds: Number(f.pierce) > 0 ? Number(f.pierce) : null,
        },
      }),
    () => setF({ ...blank, machineId, materialId: "" }),
  );
  const remove = useSave(orgId, (id: string) =>
    api(orgApi(orgId, `/rate-card/cut-speeds/${id}`), { method: "DELETE" }),
  );
  const machineName = (id: string) => machines.find((m) => m.id === id)?.name ?? id;
  const material = (id: string) => materials.find((m) => m.id === id);
  const thickness = (m: MaterialDto | undefined) =>
    m?.sheetThicknessIn ? `${m.sheetThicknessIn} in` : "no thickness";
  return (
    <Card title="Cut speeds by material">
      <p className="mb-3 text-sm text-stone-600">
        A DXF part cut in one of these materials is timed at this speed instead of the machine's
        default. When only one machine has a speed for a material, that machine gets the suggested
        cut. Speeds come from your own cut charts; the app never assumes one.
      </p>
      {rows.length > 0 && (
        <div className="mb-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-stone-500">
              <tr>
                <th>Machine</th>
                <th>Material</th>
                <th className="text-right">Thickness</th>
                <th className="text-right">in/min</th>
                <th className="text-right">Pierce</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const mat = material(r.materialId);
                return (
                  <tr key={r.id} className="border-t border-stone-100">
                    <td className="py-1">{machineName(r.machineId)}</td>
                    <td>{mat?.name ?? r.materialId}</td>
                    <td className="text-right text-stone-500">{thickness(mat)}</td>
                    <td className="text-right">{r.cutSpeedInPerMin}</td>
                    <td className="text-right">
                      {r.pierceSeconds == null ? "machine's" : `${r.pierceSeconds} s`}
                    </td>
                    <td className="text-right">
                      {admin && (
                        <Button
                          variant="ghost"
                          onClick={() => remove.mutate(r.id)}
                          disabled={remove.isPending}
                        >
                          Remove
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {admin && cutters.length === 0 && (
        <p className="text-sm text-stone-500">
          Add a laser, waterjet or plasma machine above to enter its speeds by material.
        </p>
      )}
      {admin && cutters.length > 0 && sheets.length > 0 && (
        <form
          className="grid items-end gap-2 md:grid-cols-5"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(undefined);
          }}
        >
          <Field label="Machine">
            <Select value={machineId} onChange={(e) => setF({ ...f, machineId: e.target.value })}>
              {cutters.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Material">
            <Select value={materialId} onChange={(e) => setF({ ...f, materialId: e.target.value })}>
              {sheets.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({thickness(m)})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cut speed in/min">
            <Input
              required
              inputMode="decimal"
              value={f.speed}
              onChange={(e) => setF({ ...f, speed: e.target.value })}
            />
          </Field>
          <Field label="Pierce seconds" hint="Blank = machine's">
            <Input
              inputMode="decimal"
              value={f.pierce}
              onChange={(e) => setF({ ...f, pierce: e.target.value })}
            />
          </Field>
          <Button type="submit" disabled={save.isPending}>
            Save speed
          </Button>
        </form>
      )}
      <ErrorText error={save.error ?? remove.error} />
    </Card>
  );
}

/** Machines that rough a solid from a blank (the server checks the same). */
const isRougher = (m: MachineDto) =>
  ROUGHING_MACHINE_KINDS.has(m.kind) || (m.removalRateIn3PerMin ?? 0) > 0;

/**
 * Removal rate per material: a mill's or lathe's roughing rate in one material row. A STEP part
 * quoted in that material is timed at this rate instead of the machine's single default, and when
 * only one machine has a rate for the material, that machine gets the suggested roughing.
 */
function RemovalRatesCard({
  orgId,
  rows,
  machines,
  materials,
  admin,
}: {
  orgId: string;
  rows: RemovalRateDto[];
  machines: MachineDto[];
  materials: MaterialDto[];
  admin: boolean;
}) {
  const roughers = machines.filter((m) => m.active && isRougher(m));
  const active = materials.filter((m) => m.active);
  const blank = { machineId: "", materialId: "", rate: "" };
  const [f, setF] = useState(blank);
  const machineId = f.machineId || roughers[0]?.id || "";
  const materialId = f.materialId || active[0]?.id || "";
  const save = useSave(
    orgId,
    () =>
      api(orgApi(orgId, "/rate-card/removal-rates"), {
        method: "PUT",
        body: { machineId, materialId, removalRateIn3PerMin: Number(f.rate) },
      }),
    () => setF({ ...blank, machineId, materialId: "" }),
  );
  const remove = useSave(orgId, (id: string) =>
    api(orgApi(orgId, `/rate-card/removal-rates/${id}`), { method: "DELETE" }),
  );
  const machine = (id: string) => machines.find((m) => m.id === id);
  const materialName = (id: string) => materials.find((m) => m.id === id)?.name ?? id;
  return (
    <Card title="Removal rates by material">
      <p className="mb-3 text-sm text-stone-600">
        A STEP part roughed in one of these materials is timed at this rate instead of the machine's
        default, so aluminum and steel are not quoted at the same in³/min. When only one machine has
        a rate for a material, that machine gets the suggested roughing. Rates come from your own
        cuts; the app never assumes one.
      </p>
      {rows.length > 0 && (
        <div className="mb-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-stone-500">
              <tr>
                <th>Machine</th>
                <th>Material</th>
                <th className="text-right">in³/min</th>
                <th className="text-right">Machine default</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const m = machine(r.machineId);
                return (
                  <tr key={r.id} className="border-t border-stone-100">
                    <td className="py-1">{m?.name ?? r.machineId}</td>
                    <td>{materialName(r.materialId)}</td>
                    <td className="text-right">{r.removalRateIn3PerMin}</td>
                    <td className="text-right text-stone-500">
                      {m?.removalRateIn3PerMin ? `${m.removalRateIn3PerMin}` : "none"}
                    </td>
                    <td className="text-right">
                      {admin && (
                        <Button
                          variant="ghost"
                          onClick={() => remove.mutate(r.id)}
                          disabled={remove.isPending}
                        >
                          Remove
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {admin && roughers.length === 0 && (
        <p className="text-sm text-stone-500">
          Add a mill or lathe above to enter its removal rates by material.
        </p>
      )}
      {admin && roughers.length > 0 && active.length > 0 && (
        <form
          className="grid items-end gap-2 md:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(undefined);
          }}
        >
          <Field label="Machine">
            <Select value={machineId} onChange={(e) => setF({ ...f, machineId: e.target.value })}>
              {roughers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Material">
            <Select value={materialId} onChange={(e) => setF({ ...f, materialId: e.target.value })}>
              {active.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Removal rate in³/min">
            <Input
              required
              inputMode="decimal"
              value={f.rate}
              onChange={(e) => setF({ ...f, rate: e.target.value })}
            />
          </Field>
          <Button type="submit" disabled={save.isPending}>
            Save rate
          </Button>
        </form>
      )}
      <ErrorText error={save.error ?? remove.error} />
    </Card>
  );
}

/**
 * Drill feed per material: a drilling machine's feed (in/min) in one material row. A STEP part
 * quoted in that material has its hole depths timed at this feed instead of the machine's single
 * default, and when only one machine has a feed for the material, that machine gets the suggested
 * drilling.
 */
function DrillFeedsCard({
  orgId,
  rows,
  machines,
  materials,
  admin,
}: {
  orgId: string;
  rows: DrillFeedDto[];
  machines: MachineDto[];
  materials: MaterialDto[];
  admin: boolean;
}) {
  const drills = machines.filter(
    (m) => m.active && isDrillingMachine(m.kind, m.secondsPerHole, m.drillFeedInPerMin),
  );
  const active = materials.filter((m) => m.active);
  const blank = { machineId: "", materialId: "", rate: "" };
  const [f, setF] = useState(blank);
  const machineId = f.machineId || drills[0]?.id || "";
  const materialId = f.materialId || active[0]?.id || "";
  const save = useSave(
    orgId,
    () =>
      api(orgApi(orgId, "/rate-card/drill-feeds"), {
        method: "PUT",
        body: { machineId, materialId, drillFeedInPerMin: Number(f.rate) },
      }),
    () => setF({ ...blank, machineId, materialId: "" }),
  );
  const remove = useSave(orgId, (id: string) =>
    api(orgApi(orgId, `/rate-card/drill-feeds/${id}`), { method: "DELETE" }),
  );
  const machine = (id: string) => machines.find((m) => m.id === id);
  const materialName = (id: string) => materials.find((m) => m.id === id)?.name ?? id;
  return (
    <Card title="Drill feeds by material">
      <p className="mb-3 text-sm text-stone-600">
        Holes in a STEP part quoted in one of these materials are timed at this feed instead of the
        machine's default, so stainless is not drilled at aluminum's in/min. The machine's seconds
        per hole still apply. When only one machine has a feed for a material, that machine gets the
        suggested drilling. Feeds come from your own programs; the app never assumes one.
      </p>
      {rows.length > 0 && (
        <div className="mb-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-stone-500">
              <tr>
                <th>Machine</th>
                <th>Material</th>
                <th className="text-right">in/min</th>
                <th className="text-right">Machine default</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const m = machine(r.machineId);
                return (
                  <tr key={r.id} className="border-t border-stone-100">
                    <td className="py-1">{m?.name ?? r.machineId}</td>
                    <td>{materialName(r.materialId)}</td>
                    <td className="text-right">{r.drillFeedInPerMin}</td>
                    <td className="text-right text-stone-500">
                      {m?.drillFeedInPerMin ? `${m.drillFeedInPerMin}` : "none"}
                    </td>
                    <td className="text-right">
                      {admin && (
                        <Button
                          variant="ghost"
                          onClick={() => remove.mutate(r.id)}
                          disabled={remove.isPending}
                        >
                          Remove
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {admin && drills.length === 0 && (
        <p className="text-sm text-stone-500">
          Add a mill, lathe or a machine with a time per hole above to enter its drill feeds by
          material.
        </p>
      )}
      {admin && drills.length > 0 && active.length > 0 && (
        <form
          className="grid items-end gap-2 md:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(undefined);
          }}
        >
          <Field label="Machine">
            <Select value={machineId} onChange={(e) => setF({ ...f, machineId: e.target.value })}>
              {drills.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Material">
            <Select value={materialId} onChange={(e) => setF({ ...f, materialId: e.target.value })}>
              {active.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Drill feed in/min">
            <Input
              required
              inputMode="decimal"
              value={f.rate}
              onChange={(e) => setF({ ...f, rate: e.target.value })}
            />
          </Field>
          <Button type="submit" disabled={save.isPending}>
            Save feed
          </Button>
        </form>
      )}
      <ErrorText error={save.error ?? remove.error} />
    </Card>
  );
}

/**
 * "$4.25/lb", or the supplier's unit with the exact price it charges: "$412.50/cwt ($4.125/lb)",
 * "$10.00/m ($3.048/ft)".
 */
function keptPriceText(m: MaterialDto, fmtMoney: (c: number | null) => string): string {
  const unit = priceUnit(m);
  const kept = `${fmtMoney(keptPrice(m))}/${unit}`;
  if (unit !== "cwt" && unit !== "m") return kept;
  const exact = effectivePrice(m);
  const per = unit === "cwt" ? "lb" : "ft";
  return exact === null ? kept : `${kept} (${exactMoneyText(exact, moneyCurrency())}/${per})`;
}

/** "$4.20/ft, 0.125 in cut allowance, 144 in bars (2 in remnant)" for a per-foot row. */
function perFootNote(m: MaterialDto, fmtMoney: (c: number | null) => string): string {
  const parts = [keptPriceText(m, fmtMoney)];
  if (m.stockDescription) parts[0] += ` (${m.stockDescription})`;
  if (m.cutAllowanceIn) parts.push(`${m.cutAllowanceIn} in cut allowance`);
  if (m.barLengthIn)
    parts.push(
      `${m.barLengthIn} in bars${m.barRemnantIn ? ` (${m.barRemnantIn} in remnant)` : ""}, whole bars charged`,
    );
  else parts.push("charged by length used");
  return parts.join(", ");
}

/** ", 48 × 96 in sheet, 0.25 in nest gap" for a per-sheet row with a size; "" otherwise. */
function sheetNote(m: MaterialDto): string {
  if (!m.sheetWidthIn || !m.sheetLengthIn) return "";
  const gap = m.nestGapIn === null ? ", no nest gap set" : `, ${m.nestGapIn} in nest gap`;
  return `, ${m.sheetWidthIn} × ${m.sheetLengthIn} in sheet${gap}`;
}

type RowPanel = "history" | "price" | "bar";

function MaterialsCard({
  orgId,
  rows,
  admin,
  maxAgeDays,
}: {
  orgId: string;
  rows: MaterialDto[];
  admin: boolean;
  maxAgeDays: number | null;
}) {
  const [open, setOpen] = useState<{ id: string; mode: RowPanel } | null>(null);
  const [now] = useState(() => new Date());
  const stale = rows.filter((m) => m.active && isPriceStale(m.priceSetAt, maxAgeDays, now));
  const confirm = useSave(orgId, (materialIds: string[]) =>
    api(orgApi(orgId, "/rate-card/materials/confirm-prices"), {
      method: "POST",
      body: { materialIds },
    }),
  );
  const blank = {
    name: "",
    basis: "per_lb",
    perLb: "",
    lbUnit: "lb" as "lb" | "cwt",
    density: "",
    thickness: "",
    stock: "",
    stockDesc: "",
    sheetW: "",
    sheetL: "",
    gap: "",
    perFt: "",
    ftUnit: "ft" as "ft" | "m",
    allowance: "",
    bar: "",
    remnant: "",
    scrap: "",
    min: "",
  };
  // Blank is "not set"; 0 is a real gap (shear-cut blanks), so only a positive size counts.
  const size = (v: string) => (Number(v) > 0 ? Number(v) : null);
  const gap = (v: string) => (v.trim() !== "" && Number(v) >= 0 ? Number(v) : null);
  const [f, setF] = useState(blank);
  const add = useSave(
    orgId,
    () =>
      api(orgApi(orgId, "/rate-card/materials"), {
        method: "POST",
        body: {
          name: f.name,
          pricingBasis: f.basis,
          pricePerLbCents: f.basis === "per_lb" && f.lbUnit === "lb" ? toCents(f.perLb) : null,
          pricePerCwtCents: f.basis === "per_lb" && f.lbUnit === "cwt" ? toCents(f.perLb) : null,
          densityLbPerIn3: f.basis === "per_lb" && Number(f.density) > 0 ? Number(f.density) : null,
          sheetThicknessIn:
            f.basis === "per_lb" && Number(f.thickness) > 0 ? Number(f.thickness) : null,
          stockPriceCents: f.basis === "per_stock" ? toCents(f.stock) : null,
          stockDescription: f.stockDesc.trim() || null,
          sheetWidthIn: f.basis === "per_stock" ? size(f.sheetW) : null,
          sheetLengthIn: f.basis === "per_stock" ? size(f.sheetL) : null,
          nestGapIn: f.basis === "per_stock" ? gap(f.gap) : null,
          pricePerFootCents: f.basis === "per_ft" && f.ftUnit === "ft" ? toCents(f.perFt) : null,
          pricePerMetreCents: f.basis === "per_ft" && f.ftUnit === "m" ? toCents(f.perFt) : null,
          cutAllowanceIn: f.basis === "per_ft" ? gap(f.allowance) : null,
          barLengthIn: f.basis === "per_ft" ? size(f.bar) : null,
          barRemnantIn: f.basis === "per_ft" && size(f.bar) !== null ? gap(f.remnant) : null,
          scrapBps: Math.round((Number(f.scrap) || 0) * 100),
          minChargeCents: toCents(f.min) ?? 0,
        },
      }),
    () => setF(blank),
  );
  return (
    <Card title="Materials">
      {stale.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded bg-amber-50 p-2 text-sm text-amber-900">
          <span>
            {stale.length === 1 ? "1 material price is" : `${stale.length} material prices are`}{" "}
            older than the shop's {maxAgeDays}-day limit. Draft quotes on{" "}
            {stale.length === 1 ? "it" : "them"} say so until the price is updated or confirmed.
          </span>
          {admin && stale.length > 1 && (
            <Button
              variant="secondary"
              disabled={confirm.isPending}
              title="Each supplier price still matches: date them today, prices unchanged"
              onClick={() => confirm.mutate(stale.map((m) => m.id))}
            >
              All {stale.length} still good
            </Button>
          )}
        </div>
      )}
      {confirm.error && <ErrorText error={confirm.error} />}
      <QuotesThisChanges orgId={orgId} />
      <div className="mb-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-stone-500">
            <tr>
              <th>Name</th>
              <th>Priced</th>
              <th className="whitespace-nowrap pl-3">Price set</th>
              <th className="pl-3 text-right">Scrap</th>
              <th className="pl-3 text-right">Minimum</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const days = priceAgeDays(m.priceSetAt, now);
              const old = m.active && isPriceStale(m.priceSetAt, maxAgeDays, now);
              const shown = open?.id === m.id ? open.mode : null;
              const toggle = (mode: RowPanel) =>
                setOpen(shown === mode ? null : { id: m.id, mode });
              return (
                <Fragment key={m.id}>
                  <tr
                    className={
                      m.active
                        ? "border-t border-stone-100"
                        : "border-t border-stone-100 text-stone-400"
                    }
                  >
                    <td className="py-1">
                      {m.name} {!m.active && <Badge>retired</Badge>} <SampleBadge row={m} />
                    </td>
                    <td>
                      {m.pricingBasis === "per_lb"
                        ? `${keptPriceText(m, money)}${m.densityLbPerIn3 ? `, ${m.densityLbPerIn3} lb/in³` : ""}${m.sheetThicknessIn ? `, ${m.sheetThicknessIn} in sheet` : ""}`
                        : m.pricingBasis === "per_ft"
                          ? perFootNote(m, money)
                          : `${money(m.stockPriceCents)} per ${m.stockDescription ?? "stock piece"}${sheetNote(m)}`}
                    </td>
                    <td className="whitespace-nowrap pl-3" title={m.priceSetAt}>
                      {old ? <Badge tone="amber">{ageText(days)}</Badge> : ageText(days)}
                    </td>
                    <td className="pl-3 text-right">
                      {m.pricingBasis === "per_ft" && m.barLengthIn ? (
                        <span title="Not used: with a bar length the drop is in the whole-bar count">
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">
                            not used: with a bar length the drop is in the whole-bar count
                          </span>
                        </span>
                      ) : (
                        pct(m.scrapBps)
                      )}
                    </td>
                    <td className="pl-3 text-right">{money(m.minChargeCents)}</td>
                    <td className="text-right">
                      <Button variant="ghost" onClick={() => toggle("history")}>
                        History
                      </Button>
                      {admin && m.active && (
                        <Button variant="ghost" onClick={() => toggle("price")}>
                          New price
                        </Button>
                      )}
                      {admin && m.active && m.pricingBasis === "per_ft" && (
                        <Button variant="ghost" onClick={() => toggle("bar")}>
                          Bar setup
                        </Button>
                      )}
                      {admin && old && (
                        <Button
                          variant="ghost"
                          disabled={confirm.isPending}
                          title="The supplier's price still matches: date it today, price unchanged"
                          onClick={() => confirm.mutate([m.id])}
                        >
                          Still good
                        </Button>
                      )}
                      {admin && m.active && (
                        <RetireButton orgId={orgId} kind="materials" id={m.id} />
                      )}
                    </td>
                  </tr>
                  {shown && (
                    <tr>
                      <td colSpan={6} className="bg-stone-50 p-2">
                        {shown === "history" ? (
                          <MaterialPriceHistory orgId={orgId} materialId={m.id} />
                        ) : shown === "bar" ? (
                          <MaterialBarSetup
                            orgId={orgId}
                            material={m}
                            onDone={() => setOpen(null)}
                          />
                        ) : (
                          <MaterialNewPrice
                            orgId={orgId}
                            material={m}
                            onDone={() => setOpen(null)}
                          />
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {admin && (
        <form
          className="grid items-end gap-2 md:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate(undefined);
          }}
        >
          <Field label="Name" hint="Include the grade, e.g. 6061-T6 plate">
            <Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Priced">
            <Select value={f.basis} onChange={(e) => setF({ ...f, basis: e.target.value })}>
              <option value="per_lb">by weight ({cur()}/lb)</option>
              <option value="per_stock">by stock piece</option>
              <option value="per_ft">by the foot (bar, tube, extrusion)</option>
            </Select>
          </Field>
          {f.basis === "per_lb" ? (
            <>
              <Field
                label={f.lbUnit === "cwt" ? `${cur()} per cwt (100 lb)` : `${cur()}/lb`}
                hint={
                  f.lbUnit === "cwt"
                    ? "Kept as the supplier quotes it: $412.50/cwt prices at $4.125/lb"
                    : undefined
                }
              >
                <Input
                  required
                  inputMode="decimal"
                  value={f.perLb}
                  onChange={(e) => setF({ ...f, perLb: e.target.value })}
                />
              </Field>
              <Field label="Price per">
                <Select
                  value={f.lbUnit}
                  onChange={(e) => setF({ ...f, lbUnit: e.target.value as "lb" | "cwt" })}
                >
                  <option value="lb">lb</option>
                  <option value="cwt">cwt (hundredweight, 100 lb)</option>
                </Select>
              </Field>
              <Field label="Density lb/in³" hint="Al 6061 0.0975, steel 0.284">
                <Input
                  inputMode="decimal"
                  value={f.density}
                  onChange={(e) => setF({ ...f, density: e.target.value })}
                />
              </Field>
              <Field
                label="Sheet thickness (in)"
                hint="Sheet or plate only: a DXF flat pattern then sizes the blank"
              >
                <Input
                  inputMode="decimal"
                  value={f.thickness}
                  onChange={(e) => setF({ ...f, thickness: e.target.value })}
                />
              </Field>
              <Field label="Scrap %">
                <Input
                  inputMode="decimal"
                  value={f.scrap}
                  onChange={(e) => setF({ ...f, scrap: e.target.value })}
                />
              </Field>
            </>
          ) : f.basis === "per_ft" ? (
            <>
              <Field
                label={f.ftUnit === "m" ? `${cur()} per metre` : `${cur()} per foot`}
                hint="From the supplier's price list"
              >
                <Input
                  required
                  inputMode="decimal"
                  value={f.perFt}
                  onChange={(e) => setF({ ...f, perFt: e.target.value })}
                />
              </Field>
              <Field label="Price per">
                <Select
                  value={f.ftUnit}
                  onChange={(e) => setF({ ...f, ftUnit: e.target.value as "ft" | "m" })}
                >
                  <option value="ft">foot</option>
                  <option value="m">metre</option>
                </Select>
              </Field>
              <Field label="Stock size">
                <Input
                  placeholder="1 in round 1018 CRS"
                  value={f.stockDesc}
                  onChange={(e) => setF({ ...f, stockDesc: e.target.value })}
                />
              </Field>
              <Field
                label="Cut allowance (in)"
                hint="Saw kerf and facing added to each part's blank length"
              >
                <Input
                  inputMode="decimal"
                  placeholder="0.125"
                  value={f.allowance}
                  onChange={(e) => setF({ ...f, allowance: e.target.value })}
                />
              </Field>
              <Field
                label="Bar length (in)"
                hint="Set it to charge whole bars (144 for 12 ft); blank charges the length used"
              >
                <Input
                  inputMode="decimal"
                  placeholder="144"
                  value={f.bar}
                  onChange={(e) => setF({ ...f, bar: e.target.value })}
                />
              </Field>
              {size(f.bar) !== null ? (
                <Field label="Remnant (in)" hint="End of each bar that cannot become parts">
                  <Input
                    inputMode="decimal"
                    placeholder="3"
                    value={f.remnant}
                    onChange={(e) => setF({ ...f, remnant: e.target.value })}
                  />
                </Field>
              ) : (
                <Field label="Scrap %" hint="Drop on the length used">
                  <Input
                    inputMode="decimal"
                    value={f.scrap}
                    onChange={(e) => setF({ ...f, scrap: e.target.value })}
                  />
                </Field>
              )}
            </>
          ) : (
            <>
              <Field label={`${cur()} per piece`}>
                <Input
                  required
                  inputMode="decimal"
                  value={f.stock}
                  onChange={(e) => setF({ ...f, stock: e.target.value })}
                />
              </Field>
              <Field label="Stock size">
                <Input
                  placeholder="0.75 in round x 12 ft"
                  value={f.stockDesc}
                  onChange={(e) => setF({ ...f, stockDesc: e.target.value })}
                />
              </Field>
              <Field
                label="Sheet width (in)"
                hint="Sheet stock: with length and gap, a DXF part's parts per sheet come from a nest"
              >
                <Input
                  inputMode="decimal"
                  placeholder="48"
                  value={f.sheetW}
                  onChange={(e) => setF({ ...f, sheetW: e.target.value })}
                />
              </Field>
              <Field label="Sheet length (in)">
                <Input
                  inputMode="decimal"
                  placeholder="96"
                  value={f.sheetL}
                  onChange={(e) => setF({ ...f, sheetL: e.target.value })}
                />
              </Field>
              <Field
                label="Nest gap (in)"
                hint="Between parts and from the sheet edge; 0 for sheared blanks"
              >
                <Input
                  inputMode="decimal"
                  placeholder="0.25"
                  value={f.gap}
                  onChange={(e) => setF({ ...f, gap: e.target.value })}
                />
              </Field>
            </>
          )}
          <Field label={`Minimum charge ${cur()}`}>
            <Input
              inputMode="decimal"
              value={f.min}
              onChange={(e) => setF({ ...f, min: e.target.value })}
            />
          </Field>
          <Button type="submit" disabled={add.isPending}>
            Add material
          </Button>
        </form>
      )}
      <ErrorText error={add.error} />
    </Card>
  );
}

const SOURCE_TEXT = {
  create: "added",
  edit: "edited",
  import: "imported",
  baseline: "on the card when price history began",
  confirm: "confirmed still good",
} as const;

/**
 * The number the next won job will get under the series as typed (ROADMAP "work-order-preview"),
 * so a shop moving over from an ERP sees "WO-4411" before it saves, not after its first win. The
 * server counts from the shop's own work orders; nothing is reserved. Asked once typing pauses.
 */
function NextWorkOrder({
  orgId,
  prefix,
  start,
  saved,
}: {
  orgId: string;
  prefix: string;
  start: string;
  saved: boolean;
}) {
  const typed = `prefix=${encodeURIComponent(prefix.trim())}&start=${encodeURIComponent(start.trim())}`;
  const [asked, setAsked] = useState(typed);
  useEffect(() => {
    const t = setTimeout(() => setAsked(typed), 300);
    return () => clearTimeout(t);
  }, [typed]);
  const r = useQuery({
    queryKey: ["rate-card", orgId, "work-order-preview", asked],
    queryFn: () => api<WorkOrderPreviewDto>(orgApi(orgId, `/settings/work-order-preview?${asked}`)),
    retry: false,
  });
  if (r.error) return <ErrorText error={r.error} />;
  if (!r.data) return null;
  return (
    <p className="mt-1 text-sm text-stone-600" data-testid="work-order-preview">
      Next won job: <strong>{r.data.next}</strong>
      {saved ? "" : " (once saved)"}
    </p>
  );
}

/**
 * Material price lists, part 2: open quotes (drafts and sent quotes not yet decided) with a line
 * priced at a material price the card no longer has. Drafts are re-priced on the quote page; a sent
 * quote keeps the price the customer saw, so the estimator decides whether to revise it. The query
 * key sits under ["rate-card", orgId], so every rate-card save refreshes it.
 */
function QuotesThisChanges({ orgId }: { orgId: string }) {
  const [minPct, setMinPct] = useState(0);
  const r = useQuery({
    queryKey: ["rate-card", orgId, "price-impact", minPct],
    queryFn: () =>
      api<MaterialPriceImpactDto>(
        orgApi(orgId, `/rate-card/materials/price-impact?minPct=${minPct}`),
      ),
  });
  if (!r.data) return r.error ? <ErrorText error={r.error} /> : null;
  const quoteIds = new Set(r.data.materials.flatMap((m) => m.quotes.map((q) => q.id)));
  // Nothing to say and no threshold hiding anything: stay out of the way.
  if (quoteIds.size === 0 && minPct === 0) return null;
  return (
    <div className="mb-3 rounded border border-stone-200 p-2 text-sm">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <strong>
          {quoteIds.size === 1 ? "1 open quote was" : `${quoteIds.size} open quotes were`} priced at
          a material price the rate card no longer has
        </strong>
        <label htmlFor="price-impact-min" className="flex items-center gap-1 text-stone-600">
          Moved by at least
          <Select
            id="price-impact-min"
            value={minPct}
            onChange={(e) => setMinPct(Number(e.target.value))}
            aria-label="Moved by at least"
          >
            {PRICE_IMPACT_THRESHOLDS.map((p) => (
              <option key={p} value={p}>
                {p === 0 ? "any change" : `${p}%`}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {quoteIds.size === 0 && <p className="text-stone-600">None moved by {minPct}% or more.</p>}
      {r.data.materials.map((m) => (
        <div key={m.materialId} className="mt-2">
          <p>
            {m.name}: the card now has {priceText(m.current, moneyCurrency())}
          </p>
          <ul className="ml-4 list-disc">
            {m.quotes.map((q) => (
              <li key={q.id}>
                <Link
                  to="/app/$orgId/quotes/$quoteId"
                  params={{ orgId, quoteId: q.id }}
                  className="text-sky-800 underline"
                >
                  {quoteLabel(q.quoteNumber, q.revNumber)}
                </Link>{" "}
                {q.customerCompany} <Badge>{q.status}</Badge> priced at{" "}
                {priceText(q.priced, moneyCurrency())}, {moveText(q.movePct)}
                {q.lines > 1 ? ` (${q.lines} lines)` : ""}.{" "}
                <span className="text-stone-500">
                  {q.status === "draft"
                    ? "Re-price it on the quote."
                    : "Sent at the old price; revise it if the change matters."}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {r.data.truncated && (
        <p className="mt-1 text-stone-500">
          Only the newest {r.data.quotesRead} open quotes were checked.
        </p>
      )}
    </div>
  );
}

/** Every price the material was given, newest first, with the change from the one before. */
function MaterialPriceHistory({ orgId, materialId }: { orgId: string; materialId: string }) {
  const h = useQuery({
    queryKey: ["material-prices", orgId, materialId],
    queryFn: () =>
      api<MaterialPriceHistoryDto>(orgApi(orgId, `/rate-card/materials/${materialId}/prices`)),
  });
  if (!h.data) return <ErrorText error={h.error} />;
  const entries = h.data.entries;
  if (entries.length === 0) return <p className="text-sm text-stone-600">No price history yet.</p>;
  return (
    <ol className="flex flex-col gap-1 text-sm">
      {entries.map((e, i) => (
        <li key={e.id}>
          <span className="text-stone-500">{e.createdAt.slice(0, 10)}</span>{" "}
          {priceChangeText(e, entries[i + 1] ?? null, moneyCurrency())}{" "}
          <span className="text-stone-500">
            ({SOURCE_TEXT[e.source]}
            {e.byName ? ` by ${e.byName}` : ""}
            {priceListText(e.supplier, e.priceListDate)})
          </span>
        </li>
      ))}
      {h.data.truncated && <li className="text-stone-500">Older prices are kept, not listed.</li>}
    </ol>
  );
}

/**
 * A new price from the supplier's quote: only the price changes (the rest of the row is sent as it
 * is, since PUT replaces the row). Drafts keep their rate snapshot until the estimator re-prices.
 */
function MaterialNewPrice({
  orgId,
  material: m,
  onDone,
}: {
  orgId: string;
  material: MaterialDto;
  onDone: () => void;
}) {
  const perLb = m.pricingBasis === "per_lb";
  const perFt = m.pricingBasis === "per_ft";
  // The new price is in the unit the card keeps it in (lb or cwt, ft or metre).
  const unit = priceUnit(m);
  const [v, setV] = useState(fromCents(keptPrice(m)));
  const save = useSave(
    orgId,
    () => {
      const { id: _id, priceSetAt: _p, ...row } = m;
      const cents = toCents(v);
      return api(orgApi(orgId, `/rate-card/materials/${m.id}`), {
        method: "PUT",
        body:
          unit === "cwt"
            ? { ...row, pricePerCwtCents: cents }
            : unit === "m"
              ? { ...row, pricePerMetreCents: cents }
              : perLb
                ? { ...row, pricePerLbCents: cents }
                : perFt
                  ? { ...row, pricePerFootCents: cents }
                  : { ...row, stockPriceCents: cents },
      });
    },
    () => {
      void queryClient.invalidateQueries({ queryKey: ["material-prices", orgId, m.id] });
      onDone();
    },
  );
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <Field
        label={
          unit === "cwt"
            ? `New ${cur()} per cwt`
            : unit === "m"
              ? `New ${cur()} per metre`
              : perLb
                ? `New ${cur()}/lb`
                : perFt
                  ? `New ${cur()} per foot`
                  : `New ${cur()} per stock piece`
        }
      >
        <Input required inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} />
      </Field>
      <Button type="submit" disabled={save.isPending || toCents(v) === null}>
        Save price
      </Button>
      <Button variant="secondary" onClick={onDone}>
        Cancel
      </Button>
      <p className="w-full text-xs text-stone-600">
        Sent quotes keep the price they went out at. Draft quotes keep theirs until you press
        Re-price on the quote.
      </p>
      <ErrorText error={save.error} />
    </form>
  );
}

/**
 * Material price lists, part 2: a per-foot row's bar setup edited in place (stock size, cut
 * allowance, bar length, remnant, and scrap % when no bar length is set). The price stays as it is,
 * so its date and history do not move (services/ratecard updateMaterial); New price edits that.
 * A sample blank shows parts per bar now and with the new settings before anything is saved.
 * Draft lines priced with the old setup say so until Re-price (shared/material-bar-setup.ts).
 */
function MaterialBarSetup({
  orgId,
  material: m,
  onDone,
}: {
  orgId: string;
  material: MaterialDto;
  onDone: () => void;
}) {
  const text = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  const [v, setV] = useState({
    stockDesc: m.stockDescription ?? "",
    allowance: text(m.cutAllowanceIn),
    bar: text(m.barLengthIn),
    remnant: text(m.barRemnantIn),
    scrap: m.scrapBps ? String(m.scrapBps / 100) : "",
    blank: "",
  });
  // Same readings as the add form: blank is "not set", 0 is a real allowance or remnant.
  const size = (s: string) => (Number(s) > 0 ? Number(s) : null);
  const gap = (s: string) => (s.trim() !== "" && Number(s) >= 0 ? Number(s) : null);
  const bar = size(v.bar);
  const next: BarSetup = {
    pricingBasis: "per_ft",
    cutAllowanceIn: gap(v.allowance),
    barLengthIn: bar,
    barRemnantIn: bar !== null ? gap(v.remnant) : null,
    scrapBps: bar === null ? Math.round((Number(v.scrap) || 0) * 100) : m.scrapBps,
  };
  const check = v.blank.trim() === "" ? null : blankCheckText(m, next, Number(v.blank));
  const save = useSave(
    orgId,
    () => {
      const { id: _id, priceSetAt: _p, ...row } = m;
      return api(orgApi(orgId, `/rate-card/materials/${m.id}`), {
        method: "PUT",
        body: {
          ...row,
          stockDescription: v.stockDesc.trim() || null,
          cutAllowanceIn: next.cutAllowanceIn,
          barLengthIn: next.barLengthIn,
          barRemnantIn: next.barRemnantIn,
          scrapBps: next.scrapBps,
        },
      });
    },
    onDone,
  );
  return (
    <form
      className="grid items-end gap-2 md:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <Field label="Stock size">
        <Input
          placeholder="1 in round 1018 CRS"
          value={v.stockDesc}
          onChange={(e) => setV({ ...v, stockDesc: e.target.value })}
        />
      </Field>
      <Field
        label="Cut allowance (in)"
        hint="Saw kerf and facing added to each part's blank length"
      >
        <Input
          inputMode="decimal"
          placeholder="0.125"
          value={v.allowance}
          onChange={(e) => setV({ ...v, allowance: e.target.value })}
        />
      </Field>
      <Field
        label="Bar length (in)"
        hint="Set it to charge whole bars (144 for 12 ft); blank charges the length used"
      >
        <Input
          inputMode="decimal"
          placeholder="144"
          value={v.bar}
          onChange={(e) => setV({ ...v, bar: e.target.value })}
        />
      </Field>
      {bar !== null ? (
        <Field label="Remnant (in)" hint="End of each bar that cannot become parts">
          <Input
            inputMode="decimal"
            placeholder="3"
            value={v.remnant}
            onChange={(e) => setV({ ...v, remnant: e.target.value })}
          />
        </Field>
      ) : (
        <Field label="Scrap %" hint="Drop on the length used">
          <Input
            inputMode="decimal"
            value={v.scrap}
            onChange={(e) => setV({ ...v, scrap: e.target.value })}
          />
        </Field>
      )}
      <Field label="Check a blank (in)" hint="A part's blank length, to see parts per bar">
        <Input
          inputMode="decimal"
          placeholder="2.875"
          value={v.blank}
          onChange={(e) => setV({ ...v, blank: e.target.value })}
        />
      </Field>
      <div className="flex flex-wrap gap-2 md:col-span-3">
        <Button type="submit" disabled={save.isPending}>
          Save bar setup
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
      {check && <p className="text-sm text-stone-700 md:col-span-4">{check}</p>}
      <p className="text-xs text-stone-600 md:col-span-4">
        The price and its date stay as they are. Sent quotes keep what they went out at; draft
        quotes priced with the old setup say so until you press Re-price.
      </p>
      <ErrorText error={save.error} />
    </form>
  );
}

function FinishingCard({
  orgId,
  rows,
  admin,
}: {
  orgId: string;
  rows: FinishingOpDto[];
  admin: boolean;
}) {
  const blank = {
    name: "",
    perPart: "",
    lot: "",
    outside: true,
    lead: "",
    vendor: "",
    code: "",
  };
  const [editing, setEditing] = useState<string | null>(null);
  const [f, setF] = useState(blank);
  const add = useSave(
    orgId,
    () =>
      api(orgApi(orgId, "/rate-card/finishing-ops"), {
        method: "POST",
        body: {
          name: f.name,
          perPartCents: toCents(f.perPart) ?? 0,
          lotChargeCents: toCents(f.lot) ?? 0,
          outsideService: f.outside,
          vendor: f.outside && f.vendor.trim() ? f.vendor.trim() : null,
          supplierCode: f.outside && f.code.trim() ? f.code.trim() : null,
          leadDays: f.lead ? Number(f.lead) : null,
        },
      }),
    () => setF(blank),
  );
  return (
    <Card title="Finishing and outside services">
      <table className="mb-3 w-full text-sm">
        <thead className="text-left text-stone-500">
          <tr>
            <th>Name</th>
            <th className="text-right">Per part</th>
            <th className="text-right">Lot minimum</th>
            <th>Type</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <Fragment key={o.id}>
              <tr
                className={
                  o.active
                    ? "border-t border-stone-100"
                    : "border-t border-stone-100 text-stone-400"
                }
              >
                <td className="py-1">
                  {o.name} {!o.active && <Badge>retired</Badge>} <SampleBadge row={o} />
                  {o.outsideService && (o.vendor || o.supplierCode) && (
                    <div className="text-xs text-stone-600">
                      {o.vendor ?? "vendor not named"}
                      {o.supplierCode ? `, supplier code ${o.supplierCode}` : ""}
                    </div>
                  )}
                </td>
                <td className="text-right">{money(o.perPartCents)}</td>
                <td className="text-right">{money(o.lotChargeCents)}</td>
                <td>
                  {o.outsideService ? "outside" : "in-house"}
                  {o.leadDays != null ? `, ${o.leadDays} d` : ""}
                </td>
                <td className="text-right whitespace-nowrap">
                  {admin && o.active && o.outsideService && (
                    <Button
                      variant="secondary"
                      onClick={() => setEditing(editing === o.id ? null : o.id)}
                    >
                      Vendor
                    </Button>
                  )}{" "}
                  {admin && o.active && (
                    <RetireButton orgId={orgId} kind="finishing-ops" id={o.id} />
                  )}
                </td>
              </tr>
              {editing === o.id && (
                <tr>
                  <td colSpan={5} className="pb-2">
                    <VendorForm orgId={orgId} op={o} onDone={() => setEditing(null)} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      {admin && (
        <form
          className="grid items-end gap-2 md:grid-cols-6"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate(undefined);
          }}
        >
          <Field label="Name">
            <Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label={`${cur()} per part`}>
            <Input
              inputMode="decimal"
              value={f.perPart}
              onChange={(e) => setF({ ...f, perPart: e.target.value })}
            />
          </Field>
          <Field label={`Lot minimum ${cur()}`}>
            <Input
              inputMode="decimal"
              value={f.lot}
              onChange={(e) => setF({ ...f, lot: e.target.value })}
            />
          </Field>
          <Field label="Lead days">
            <Input
              inputMode="numeric"
              value={f.lead}
              onChange={(e) => setF({ ...f, lead: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.outside}
              onChange={(e) => setF({ ...f, outside: e.target.checked })}
            />{" "}
            Outside service
          </label>
          <Button type="submit" disabled={add.isPending}>
            Add finish
          </Button>
          {f.outside && (
            <>
              <Field label="Vendor" hint="Who does it, e.g. Acme Plating">
                <Input
                  maxLength={120}
                  value={f.vendor}
                  onChange={(e) => setF({ ...f, vendor: e.target.value })}
                />
              </Field>
              <Field
                label="Supplier code"
                hint="The customer's approval code for this vendor (AS9102 Form 2)"
              >
                <Input
                  maxLength={120}
                  value={f.code}
                  onChange={(e) => setF({ ...f, code: e.target.value })}
                />
              </Field>
            </>
          )}
        </form>
      )}
      <ErrorText error={add.error} />
      <p className="mt-2 text-xs text-stone-600">
        An outside service&apos;s vendor and supplier code go on the first article&apos;s Form 2 row
        for that process, so the code is typed once here, not on every report. A code typed on a
        report wins over this one.
      </p>
    </Card>
  );
}

/** An outside service's vendor and the customer's approval code for it, edited in place. */
function VendorForm({
  orgId,
  op,
  onDone,
}: {
  orgId: string;
  op: FinishingOpDto;
  onDone: () => void;
}) {
  const [v, setV] = useState({ vendor: op.vendor ?? "", code: op.supplierCode ?? "" });
  const save = useSave(
    orgId,
    () =>
      api(orgApi(orgId, `/rate-card/finishing-ops/${op.id}`), {
        method: "PATCH",
        body: {
          vendor: v.vendor.trim() || null,
          supplierCode: v.code.trim() || null,
        },
      }),
    onDone,
  );
  return (
    <form
      className="grid items-end gap-2 md:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <Field label={`Vendor for ${op.name}`}>
        <Input
          maxLength={120}
          value={v.vendor}
          onChange={(e) => setV({ ...v, vendor: e.target.value })}
        />
      </Field>
      <Field label="Supplier code" hint="The customer's approval code for this vendor">
        <Input
          maxLength={120}
          value={v.code}
          onChange={(e) => setV({ ...v, code: e.target.value })}
        />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={save.isPending}>
          Save vendor
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
      <ErrorText error={save.error} />
    </form>
  );
}
