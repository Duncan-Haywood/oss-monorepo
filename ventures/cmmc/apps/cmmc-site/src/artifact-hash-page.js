// The free artifact hasher on /cmmc-artifact-hashing. Files are read and hashed in this browser
// with the Web Crypto API (SHA-256); nothing is uploaded or stored. The result is built with DOM
// nodes and textContent only: no string from a file ever passes through HTML parsing.

import { displayName, hex, listCsv, listIssues, manifest, sortRows } from "./artifact-hash-lib.js";

const $ = (id) => document.getElementById(id);
const out = $("hash-out");

let rows = [];
let urls = [];

/** An element with text content and attributes; children appended in order. */
function el(tag, { text, attrs = {} } = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  for (const c of children) node.append(c);
  return node;
}

function status(text) {
  out.replaceChildren(el("p", { text, attrs: { role: "status" } }));
}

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
    out.replaceChildren();
    return;
  }
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    status(`Hashing ${i + 1} of ${list.length}…`);
    const sha256 = hex(await crypto.subtle.digest("SHA-256", await f.arrayBuffer()));
    rows.push({ name: displayName(f), sha256, size: f.size });
  }
  render();
}

function render() {
  const issues = listIssues(rows);
  const csvLink = el("a", {
    text: "Download the list (CSV)",
    attrs: { class: "button", download: "cmmc-artifact-hashes.csv" },
  });
  csvLink.href = download(listCsv(rows), "text/csv");
  const sumLink = el("a", { text: "sha256sum file", attrs: { download: "cmmc-artifacts.sha256" } });
  sumLink.href = download(manifest(rows), "text/plain");

  const parts = [
    el("p", {
      text: `${rows.length} file${rows.length === 1 ? "" : "s"} hashed with SHA-256, in this browser.`,
      attrs: { role: "status" },
    }),
    el("p", {}, csvLink, " ", sumLink),
  ];
  if (issues.length)
    parts.push(
      el(
        "div",
        { attrs: { class: "status" } },
        el("p", { text: "Check before it goes to the assessor:" }),
        el("ul", {}, ...issues.map((t) => el("li", { text: t }))),
      ),
    );
  const head = el(
    "tr",
    {},
    ...["Artifact name", "SHA-256", "Bytes"].map((h) =>
      el("th", { text: h, attrs: { scope: "col" } }),
    ),
  );
  const body = sortRows(rows).map((r) =>
    el(
      "tr",
      {},
      el("td", { text: r.name }),
      el("td", {}, el("code", { text: r.sha256 })),
      el("td", { text: String(r.size) }),
    ),
  );
  parts.push(
    el(
      "div",
      { attrs: { class: "table-wrap" } },
      el("table", {}, el("thead", {}, head), el("tbody", {}, ...body)),
    ),
  );
  out.replaceChildren(...parts);
}

$("hash-form")?.addEventListener("submit", (e) => e.preventDefault());
$("hash-files")?.addEventListener("change", (e) => hashFiles(e.target.files ?? []));
$("hash-folder")?.addEventListener("change", (e) => hashFiles(e.target.files ?? []));
