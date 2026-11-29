// The CRM reader's result, priced: each of the 110 Level 2 requirements put with the party the matrix
// gives it (or "missing" when the matrix leaves it out), with its SPRS point value. Pure and shared by
// the page (shipped as crm-summary.js) and test/crm-reader.test.mjs.

/**
 * @param {{ marks: { controlId: string, party: "customer"|"provider"|"shared"|"na", lines: number[] }[] }} plan
 *   from the workspace's planCrmImport
 * @param {{ nistId: string, code: string, text: string, weight: number }[]} requirements sprs.mjs REQUIREMENTS
 */
export function summarise(plan, requirements) {
  const byCode = new Map(plan.marks.map((m) => [m.controlId, m]));
  const groups = { provider: [], shared: [], yours: [], missing: [] };
  const rows = [];
  for (const r of requirements) {
    const m = byCode.get(r.code);
    const group = !m
      ? "missing"
      : m.party === "provider" || m.party === "shared"
        ? m.party
        : "yours";
    groups[group].push(r);
    rows.push({ ...r, group, party: m?.party ?? null, lines: m?.lines ?? [] });
  }
  const sum = (list) => list.reduce((s, r) => s + r.weight, 0);
  const label = {
    provider: "Provider",
    shared: "Shared",
    yours: "Customer",
    missing: "Not in the matrix (customer)",
  };
  const cell = (v) => (/[",\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  const csv = [
    "Requirement,NIST SP 800-171 Rev. 2,SPRS points,Who carries it (per the matrix),Matrix lines",
    ...rows.map((r) =>
      [
        r.code,
        r.nistId,
        String(r.weight),
        r.party === "na" ? "Not applicable (customer)" : label[r.group],
        r.lines.join(" "),
      ]
        .map(cell)
        .join(","),
    ),
  ].join("\r\n");
  return {
    ...groups,
    points: {
      provider: sum(groups.provider),
      shared: sum(groups.shared),
      yours: sum(groups.yours),
      missing: sum(groups.missing),
    },
    rows,
    csv: `${csv}\r\n`,
  };
}
