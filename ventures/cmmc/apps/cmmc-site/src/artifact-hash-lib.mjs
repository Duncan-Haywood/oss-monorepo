// The free artifact hasher's pure part, shared by the page script (artifact-hash-page.js, copied
// next to it as artifact-hash-lib.js) and the tests. Browser-safe: no imports, no Node APIs.
// The CSV columns and the sha256sum lines match the workspace's own artifact list
// (apps/cmmc/src/shared/artifact-list.ts); test/artifact-hashes.test.mjs checks the header.

export const ALGORITHM = "SHA-256";

export const CSV_HEADER = ["Artifact name", "Hash value", "Hashing algorithm", "Size (bytes)"];

/** Lowercase hex of a digest's bytes. */
export function hex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * A file's path as the list should show it: the folder-relative path when a folder was chosen,
 * else the name; separators made "/", control characters replaced, so one line is one file.
 */
export function displayName(file) {
  const raw = file.webkitRelativePath || file.name || "file";
  return [...raw.replaceAll("\\", "/")]
    .map((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code < 0x20 || code === 0x7f ? "_" : ch;
    })
    .join("");
}

const csvCell = (v) => {
  const s = String(v);
  // A cell that a spreadsheet would read as a formula is prefixed with an apostrophe.
  const guarded = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};

/** rows: [{ name, sha256, size }], sorted by name for a stable list. */
export function sortRows(rows) {
  return [...rows].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export function listCsv(rows) {
  const body = sortRows(rows).map((r) => [r.name, r.sha256, ALGORITHM, String(r.size)]);
  return `${[CSV_HEADER, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** `sha256sum -c` format: hash, two spaces, name. */
export function manifest(rows) {
  const lines = sortRows(rows).map((r) => `${r.sha256}  ${r.name}`);
  return lines.length ? `${lines.join("\n")}\n` : "";
}

/** What to fix before the list goes to the assessor: one name for two contents, repeats. */
export function listIssues(rows) {
  const byName = new Map();
  const byHash = new Map();
  for (const r of rows) {
    const k = r.name.toLowerCase();
    byName.set(k, [...(byName.get(k) ?? []), r]);
    byHash.set(r.sha256, [...(byHash.get(r.sha256) ?? []), r]);
  }
  const issues = [];
  for (const group of byName.values())
    if (new Set(group.map((r) => r.sha256)).size > 1)
      issues.push(
        `${group[0].name}: ${group.length} files share this name with different contents. Rename them so each name means one file.`,
      );
  for (const group of byHash.values())
    if (group.length > 1)
      issues.push(
        `${group.map((r) => r.name).join(", ")}: the same contents ${group.length} times. Keep one unless each is evidence in its own right.`,
      );
  for (const r of rows)
    if (r.size === 0) issues.push(`${r.name}: the file is empty, so its hash proves nothing.`);
  return issues;
}
