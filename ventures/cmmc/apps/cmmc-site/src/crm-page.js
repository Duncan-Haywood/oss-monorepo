// The free customer responsibility matrix reader on /cmmc-customer-responsibility-matrix. It runs the
// workspace's own reader (crm-lib-*.js, built from apps/cmmc/src/shared by build.mjs) on a file read in
// this browser, and prices each requirement with the SPRS calculator's point values (sprs.js). Nothing
// is sent anywhere. Every string from the file goes through esc() before it reaches the page.

import { EXAMPLE_CSV } from "./crm-example.js";
import { planCrmImport } from "./crm-lib-crm-import.js";
import { countIdCells, gridToCsv, looksLikeWorkbook } from "./crm-lib-sheet-import.js";
import { readXlsx } from "./crm-lib-xlsx.js";
import { summarise } from "./crm-summary.js";
import { REQUIREMENTS } from "./sprs.js";

const $ = (id) => document.getElementById(id);
const out = $("crm-out");
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

let sheets = null; // [{ name, csv }] for a workbook
let csv = null;
let where = "Line";

$("crm-form")?.addEventListener("submit", (e) => e.preventDefault());
$("crm-provider")?.addEventListener("input", render);
$("crm-example")?.addEventListener("click", () => {
  sheets = null;
  where = "Line";
  csv = EXAMPLE_CSV;
  render();
});
$("crm-file")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  sheets = null;
  csv = null;
  out.innerHTML = "";
  if (!file) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksLikeWorkbook(bytes)) {
    where = "Line";
    csv = new TextDecoder().decode(bytes);
    render();
    return;
  }
  try {
    const read = await readXlsx(bytes);
    let best = 0;
    read.forEach((s, i) => {
      if (countIdCells(s.grid, 2) > countIdCells(read[best]?.grid ?? [], 2)) best = i;
    });
    sheets = read.map((s) => ({ name: s.name, csv: gridToCsv(s.grid) }));
    where = "Row";
    csv = sheets[best]?.csv ?? null;
    render(best);
  } catch (err) {
    // Text, never HTML: the message can quote the file.
    const alert = document.createElement("p");
    alert.setAttribute("role", "alert");
    alert.textContent = err instanceof Error ? err.message : "This workbook could not be read.";
    out.replaceChildren(alert);
  }
});

function sheetPicker(selected) {
  if (!sheets || sheets.length < 2) return "";
  const opts = sheets
    .map(
      (s, i) => `<option value="${i}"${i === selected ? " selected" : ""}>${esc(s.name)}</option>`,
    )
    .join("");
  return `<p><label for="crm-sheet">Sheet</label> <select id="crm-sheet">${opts}</select></p>`;
}

function render(selected = 0) {
  if (csv === null) return;
  const provider = $("crm-provider")?.value ?? "";
  const plan = planCrmImport(csv, provider);
  const s = summarise(plan, REQUIREMENTS);
  const parts = [sheetPicker(selected)];
  if (plan.layout) {
    const cols =
      plan.layout === "column"
        ? `<q>${esc(plan.columns.responsibility)}</q>`
        : ["customer", "provider", "shared"]
            .filter((p) => plan.columns[p])
            .map((p) => `<q>${esc(plan.columns[p])}</q> (${p})`)
            .join(", ");
    parts.push(
      `<p>Read requirement ids from <q>${esc(plan.columns.id)}</q> and who carries them from ${cols}.</p>`,
    );
  }
  if (plan.marks.length > 0) {
    parts.push(`<div class="table-wrap"><table>
<caption>The 110 Level 2 requirements, by who carries them</caption>
<thead><tr><th scope="col">Who carries it</th><th scope="col">Requirements</th><th scope="col">SPRS points</th></tr></thead>
<tbody>
<tr><th scope="row">Provider</th><td>${s.provider.length}</td><td>${s.points.provider}</td></tr>
<tr><th scope="row">Shared</th><td>${s.shared.length}</td><td>${s.points.shared}</td></tr>
<tr><th scope="row">Yours (marked Customer or not applicable)</th><td>${s.yours.length}</td><td>${s.points.yours}</td></tr>
<tr><th scope="row">Yours (not in the matrix)</th><td>${s.missing.length}</td><td>${s.points.missing}</td></tr>
</tbody></table></div>
<p>Every one of these still counts in your SPRS score: the provider's part is assessed with yours. Your own work is the
${s.yours.length + s.missing.length} requirements left to you plus your part of the ${s.shared.length} shared ones.</p>`);
    parts.push(list("Not in the matrix (yours)", s.missing, "missing"));
    parts.push(list("Shared: write your part in the SSP", s.shared, "shared"));
    parts.push(list("Carried by the provider: point to its evidence", s.provider, "provider"));
    parts.push(
      `<p><a id="crm-csv" download="crm-reading.csv" href="data:text/csv;charset=utf-8,${encodeURIComponent(s.csv)}">Download all 110 as CSV</a> (requirement, points, who carries it, matrix lines).</p>`,
    );
  }
  if (plan.notices.length > 0)
    parts.push(
      `<ul>${plan.notices.map((n) => `<li>${n.line !== null ? `${where} ${n.line}: ` : ""}${esc(n.message)}</li>`).join("")}</ul>`,
    );
  if (plan.issues.length > 0) {
    const shown = plan.issues.slice(0, 50);
    parts.push(
      `<ul role="status">${shown.map((i) => `<li>${i.line !== null ? `${where} ${i.line}: ` : ""}${esc(i.message)}</li>`).join("")}${plan.issues.length > 50 ? `<li>…and ${plan.issues.length - 50} more.</li>` : ""}</ul>`,
    );
  }
  out.innerHTML = parts.join("\n");
  $("crm-sheet")?.addEventListener("change", (e) => {
    const i = Number(e.target.value);
    csv = sheets?.[i]?.csv ?? null;
    render(i);
  });
}

function list(title, rows, kind) {
  if (rows.length === 0) return "";
  const items = rows
    .map(
      (r) =>
        `<li><strong>${esc(r.code)}</strong> (${r.weight} pt${r.weight === 1 ? "" : "s"}): ${esc(r.text)}</li>`,
    )
    .join("");
  return `<details${kind === "missing" ? " open" : ""}><summary>${esc(title)} (${rows.length})</summary><ul>${items}</ul></details>`;
}
