// Schedule C Part IV on the worksheet page: the lines as the worksheet fills them, and the form for what only
// the seller knows about the vehicle (line 43, the year's total and commuting miles, lines 45 to 47b), saved
// per tax year (routes/org/reports.ts, "/vehicle/:year"). Business miles (44a) stay the mileage log's.
// A seller with more than one vehicle (up to MAX_VEHICLES) picks which one to fill in; the second and later go
// on a statement with the same lines, shown under the form's.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, orgPath } from "../lib/api";
import { ErrorText } from "../routes/public";

/** Same as the worker's MAX_VEHICLES (services/books/vehicle.ts). */
export const MAX_VEHICLES = 5;

export const vehicleLabel = (vehicle: number, name: string | null | undefined) =>
  name ? `Vehicle ${vehicle} (${name})` : `Vehicle ${vehicle}`;

export interface Vehicle {
  /** 1 to MAX_VEHICLES; absent on an older response, meaning 1. */
  vehicle?: number;
  name?: string | null;
  placedInService: string | null;
  odometerStart: number | null;
  odometerEnd: number | null;
  totalMiles: number | null;
  commuteMiles: number | null;
  offDutyPersonalUse: boolean | null;
  anotherVehicle: boolean | null;
  evidence: boolean | null;
  evidenceWritten: boolean | null;
}

export interface PartIVLine {
  line: string;
  label: string;
  value: string | null;
  note?: string;
}

const str = (n: number | null) => (n == null ? "" : String(n));
const num = (s: string) => {
  const t = s.trim().replace(/,/g, "");
  return t === "" ? null : Number(t);
};
type Answer = "" | "yes" | "no";
const ans = (b: boolean | null): Answer => (b == null ? "" : b ? "yes" : "no");
const bool = (a: Answer) => (a === "" ? null : a === "yes");

function YesNo({
  name,
  label,
  value,
  onChange,
}: {
  name: string;
  label: string;
  value: Answer;
  onChange: (a: Answer) => void;
}) {
  return (
    <fieldset className="w-full">
      <legend className="text-sm">{label}</legend>
      <div className="flex gap-4 text-sm">
        {(["yes", "no", ""] as const).map((a) => (
          <label key={a || "blank"} className="flex items-center gap-1">
            <input type="radio" name={name} checked={value === a} onChange={() => onChange(a)} />
            {a === "yes" ? "Yes" : a === "no" ? "No" : "Not answered"}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function PartIVLines({ lines }: { lines: PartIVLine[] }) {
  return (
    <table className="w-full text-sm" data-testid="part-iv-lines">
      <tbody>
        {lines.map((l) => (
          <tr key={l.line} className="border-t border-stone-100 align-top">
            <td className="w-12 py-1 pr-2 font-mono">{l.line}</td>
            <td className="py-1 pr-2">
              {l.label}
              {l.note && <div className="text-xs text-stone-500">{l.note}</div>}
            </td>
            <td className="py-1 text-right whitespace-nowrap">
              {l.value ?? <span className="text-stone-400">blank</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export interface StatementVehicle {
  vehicle: number;
  name: string | null;
  lines: PartIVLine[];
}

/** The second and later vehicles' Part IV lines, for a statement attached to the return. */
export function PartIVStatement({ vehicles }: { vehicles: StatementVehicle[] }) {
  if (vehicles.length === 0) return null;
  return (
    <div className="mt-3" data-testid="part-iv-statement">
      <h3 className="text-sm font-medium">Statement: other vehicles</h3>
      <p className="text-xs text-stone-500">
        Part IV has room for one vehicle, so the first is on the form above and each other vehicle
        is listed here with the same lines. The Schedule C instructions (line 9) say to attach a
        statement with the Part IV information for each additional vehicle; print or download this
        worksheet for it. A seller who must file Form 4562 for another reason gives every vehicle on
        Form 4562 Part V instead. Line 9 already counts every vehicle's miles.
      </p>
      {vehicles.map((v) => (
        <div key={v.vehicle} className="mt-2">
          <div className="text-sm">{vehicleLabel(v.vehicle, v.name)}</div>
          <PartIVLines lines={v.lines} />
        </div>
      ))}
    </div>
  );
}

/**
 * Picks which vehicle to fill in. Vehicles with a saved entry or with trips get a button; "Add a vehicle"
 * opens a blank form for the next free number.
 */
export function VehiclePicker({
  orgId,
  year,
  saved,
  driven,
}: {
  orgId: string;
  year: number;
  saved: Vehicle[];
  /** Vehicle numbers that have business trips in the year. */
  driven: number[];
}) {
  const known = [...new Set([1, ...saved.map((v) => v.vehicle ?? 1), ...driven])].sort(
    (a, b) => a - b,
  );
  const [extra, setExtra] = useState<number | null>(null);
  const shown = extra != null && !known.includes(extra) ? [...known, extra] : known;
  const [picked, setPicked] = useState(1);
  const current = shown.includes(picked) ? picked : 1;
  const next = Array.from({ length: MAX_VEHICLES }, (_, i) => i + 1).find(
    (n) => !shown.includes(n),
  );
  const entry = saved.find((v) => (v.vehicle ?? 1) === current) ?? null;
  return (
    <div data-testid="vehicle-picker">
      {(shown.length > 1 || next != null) && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm" role="tablist">
          {shown.map((n) => {
            const name = saved.find((v) => (v.vehicle ?? 1) === n)?.name;
            return (
              <button
                key={n}
                type="button"
                role="tab"
                aria-selected={n === current}
                className={n === current ? "btn" : "btn-secondary"}
                onClick={() => setPicked(n)}
              >
                {vehicleLabel(n, name)}
              </button>
            );
          })}
          {next != null && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setExtra(next);
                setPicked(next);
              }}
            >
              Add a vehicle
            </button>
          )}
        </div>
      )}
      <VehicleForm
        key={`${year}-${current}-${JSON.stringify(entry)}`}
        orgId={orgId}
        year={year}
        vehicle={current}
        saved={entry}
      />
    </div>
  );
}

export function VehicleForm({
  orgId,
  year,
  vehicle = 1,
  saved,
}: {
  orgId: string;
  year: number;
  vehicle?: number;
  saved: Vehicle | null;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState(saved?.name ?? "");
  const [pis, setPis] = useState(saved?.placedInService ?? "");
  const [odoStart, setOdoStart] = useState(str(saved?.odometerStart ?? null));
  const [odoEnd, setOdoEnd] = useState(str(saved?.odometerEnd ?? null));
  const [total, setTotal] = useState(str(saved?.totalMiles ?? null));
  const [commute, setCommute] = useState(str(saved?.commuteMiles ?? null));
  const [offDuty, setOffDuty] = useState<Answer>(ans(saved?.offDutyPersonalUse ?? null));
  const [another, setAnother] = useState<Answer>(ans(saved?.anotherVehicle ?? null));
  const [evidence, setEvidence] = useState<Answer>(ans(saved?.evidence ?? null));
  const [written, setWritten] = useState<Answer>(ans(saved?.evidenceWritten ?? null));
  const done = () => {
    qc.invalidateQueries({ queryKey: ["schedule-c", orgId, year] });
    qc.invalidateQueries({ queryKey: ["vehicles", orgId, year] });
  };
  const path = orgPath(orgId, `/reports/vehicle/${year}?vehicle=${vehicle}`);
  const save = useMutation({
    mutationFn: () =>
      api(path, {
        method: "PUT",
        body: {
          name: name.trim() || null,
          placedInService: pis || null,
          odometerStart: num(odoStart),
          odometerEnd: num(odoEnd),
          totalMiles: num(total),
          commuteMiles: num(commute),
          offDutyPersonalUse: bool(offDuty),
          anotherVehicle: bool(another),
          evidence: bool(evidence),
          evidenceWritten: evidence === "yes" ? bool(written) : null,
        },
      }),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: () => api(path, { method: "DELETE" }),
    onSuccess: done,
  });
  const s = num(odoStart);
  const e = num(odoEnd);
  const fromOdometer = s != null && e != null && e >= s ? Math.round((e - s) * 10) / 10 : null;
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-3 border-t border-stone-200 pt-3"
      data-testid="vehicle-form"
      onSubmit={(ev) => {
        ev.preventDefault();
        save.mutate();
      }}
    >
      <p className="w-full text-sm text-stone-600">
        The vehicle you drove for the business in {year}. Business miles come from your mileage log;
        the rest only you know. Any field can be left blank and filled in later. The odometer
        readings at the start and end of the year are the usual way to know the total; write them
        down on January 1.
      </p>
      <label>
        <span className="label">Name (optional)</span>
        <input
          className="input w-48"
          maxLength={60}
          placeholder={`Vehicle ${vehicle}`}
          value={name}
          onChange={(ev) => setName(ev.target.value)}
        />
      </label>
      <label>
        <span className="label">Line 43: in business use from</span>
        <input
          className="input"
          type="date"
          value={pis}
          onChange={(ev) => setPis(ev.target.value)}
        />
      </label>
      <label>
        <span className="label">Odometer, start of {year}</span>
        <input
          className="input w-32"
          inputMode="decimal"
          value={odoStart}
          onChange={(ev) => setOdoStart(ev.target.value)}
        />
      </label>
      <label>
        <span className="label">Odometer, end of {year}</span>
        <input
          className="input w-32"
          inputMode="decimal"
          value={odoEnd}
          onChange={(ev) => setOdoEnd(ev.target.value)}
        />
      </label>
      <label>
        <span className="label">Total miles in {year}</span>
        <input
          className="input w-32"
          inputMode="decimal"
          placeholder={fromOdometer == null ? "" : `${fromOdometer} (odometer)`}
          value={total}
          onChange={(ev) => setTotal(ev.target.value)}
        />
      </label>
      <label>
        <span className="label">Line 44b: commuting miles</span>
        <input
          className="input w-32"
          inputMode="decimal"
          value={commute}
          onChange={(ev) => setCommute(ev.target.value)}
        />
      </label>
      <YesNo
        name={`v45-${year}-${vehicle}`}
        label="Line 45: was the vehicle available for personal use during off-duty hours?"
        value={offDuty}
        onChange={setOffDuty}
      />
      <YesNo
        name={`v46-${year}-${vehicle}`}
        label="Line 46: do you (or your spouse) have another vehicle available for personal use?"
        value={another}
        onChange={setAnother}
      />
      <YesNo
        name={`v47a-${year}-${vehicle}`}
        label="Line 47a: do you have evidence to support the deduction? (A log with each trip's date, purpose and miles is evidence.)"
        value={evidence}
        onChange={setEvidence}
      />
      {evidence === "yes" && (
        <YesNo
          name={`v47b-${year}-${vehicle}`}
          label="Line 47b: is the evidence written?"
          value={written}
          onChange={setWritten}
        />
      )}
      <button className="btn" type="submit" disabled={save.isPending}>
        Save {vehicleLabel(vehicle, null).toLowerCase()} for {year}
      </button>
      {saved && (
        <button
          className="btn-secondary"
          type="button"
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
        >
          Remove
        </button>
      )}
      <ErrorText error={save.error ?? remove.error} />
    </form>
  );
}
