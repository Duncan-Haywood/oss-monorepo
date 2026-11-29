// The free artifact hasher on /cmmc-artifact-hashing. Files are read and hashed in this browser
// with the Web Crypto API (SHA-256); nothing is uploaded or stored. Every string from a file name
// goes through esc() before it reaches the page.

import { displayName, hex, listCsv, listIssues, manifest, sortRows } from "./artifact-hash-lib.js";

const $ = (id) => document.getElementById(id);
const out = $("hash-out");
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

let rows = [];
let urls = [];

const download = (text, type) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  urls.push(url);
  return url;
};

async function hashFiles(files) {
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  rows = [];
  const list = [...files];
  if (!list.length) {
    out.innerHTML = "";
    return;
  }
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    out.innerHTML = `<p role="status">Hashing ${i + 1} of ${list.length}…</p>`;
    const name = displayName(f);
    const sha256 = hex(await crypto.subtle.digest("SHA-256", await f.arrayBuffer()));
    rows.push({ name, sha256, size: f.size });
  }
  render();
}

function render() {
  const issues = listIssues(rows);
  const csvUrl = download(listCsv(rows), "text/csv");
  const sumUrl = download(manifest(rows), "text/plain");
  out.innerHTML = `<p role="status"><strong>${rows.length} file${rows.length === 1 ? "" : "s"} hashed</strong> with SHA-256, in this browser.</p>
<p><a class="button" href="${csvUrl}" download="cmmc-artifact-hashes.csv">Download the list (CSV)</a>
<a href="${sumUrl}" download="cmmc-artifacts.sha256">sha256sum file</a></p>
${issues.length ? `<div class="status"><p><strong>Check before it goes to the assessor:</strong></p><ul>${issues.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}
<div class="table-wrap"><table><thead><tr><th scope="col">Artifact name</th><th scope="col">SHA-256</th><th scope="col">Bytes</th></tr></thead>
<tbody>${sortRows(rows)
    .map(
      (r) =>
        `<tr><td>${esc(r.name)}</td><td><code>${esc(r.sha256)}</code></td><td>${r.size}</td></tr>`,
    )
    .join("")}</tbody></table></div>`;
}

$("hash-form")?.addEventListener("submit", (e) => e.preventDefault());
$("hash-files")?.addEventListener("change", (e) => hashFiles(e.target.files ?? []));
$("hash-folder")?.addEventListener("change", (e) => hashFiles(e.target.files ?? []));
