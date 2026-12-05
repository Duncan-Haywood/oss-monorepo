// Repair the attached supporting documents (BG-24) of a UBL or CII file, where the fix is
// fully determined by the file itself (2026-11-30, attachment-repair).
//
// attachments.mjs finds what the official rules refuse (INV-073) and what no rule opens
// (INV-074). Most of those mistakes have one right answer that the file already carries:
//
// - the MIME code (mimeCode). When the content's first bytes say PDF, PNG or JPEG, that is
//   the type, whatever the code says or if it says nothing (a scan sent as image/png that is
//   a JPEG, a PDF with no code). Without a signature, a code that is only written wrong is
//   rewritten: "application/PDF" to lower case, "image/jpg" to "image/jpeg" (BR-CL-24).
//   A ZIP container (xlsx, ods, but also Word and plain ZIP) or an old Office file is never
//   guessed: a person picks or converts it.
// - the content. Text that is base64 once a "data:...;base64," prefix is cut, the URL-safe
//   alphabet (- and _) is mapped back, or the "=" padding is restored, is rewritten in plain
//   base64. Anything else is left: the original file is needed.
// - the file name (filename). A missing one is made from the document reference (BT-122)
//   and the type's extension; two names that are the same, or differ only in case, get
//   "-2", "-3" before the extension (XRechnung BR-DE-22; Windows and macOS keep one of two
//   names that differ in case).
// - in CII, a supporting document with no TypeCode gets TypeCode 916, where the EN 16931
//   binding reads BG-24. A document with another TypeCode is left: it may mean something else.
//
// Never changed: a missing document reference (BR-52; only the seller knows what the file
// is), the bytes of a file (no conversion), and anything in a file whose attachments the
// checks do not read (outside EN 16931). Edits go to the original text so every other byte
// stays. The checks decide what is wrong: an attachment with no INV-073 or INV-074 finding
// is not touched.

import { ALLOWED_MIME, base64Head, inspectAttachments } from "./attachments.mjs";
import { tagRe, firstChild } from "./repair-ubl.mjs";

const P = "(?:[\\w.-]+:)?";

// Signatures that name exactly one allowed type. A ZIP container names several.
const SNIFF = [
  [[0x25, 0x50, 0x44, 0x46], "application/pdf"],
  [[0x89, 0x50, 0x4e, 0x47], "image/png"],
  [[0xff, 0xd8, 0xff], "image/jpeg"],
];
const MAGIC_OF = {
  "application/pdf": [0x25, 0x50, 0x44, 0x46],
  "image/png": [0x89, 0x50, 0x4e, 0x47],
  "image/jpeg": [0xff, 0xd8, 0xff],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [0x50, 0x4b, 0x03, 0x04],
  "application/vnd.oasis.opendocument.spreadsheet": [0x50, 0x4b, 0x03, 0x04],
};
const EXT = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.oasis.opendocument.spreadsheet": "ods",
};
const own = (map, key) => (Object.hasOwn(map, key) ? map[key] : undefined);
const starts = (head, sig) => Array.isArray(head) && sig.every((b, k) => head[k] === b);
const sniff = (head) => SNIFF.find(([sig]) => starts(head, sig))?.[1] ?? null;

/** Plain base64 for text that is base64 in a near form (data URL, URL-safe, no padding), or null. */
export function normalizeBase64(text) {
  let s = String(text ?? "").trim().replace(/^data:[^,]{0,200};base64,/i, "").replace(/\s+/g, "");
  if (!s) return null;
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  s = s.replace(/=+$/, "");
  if (!s || s.length % 4 === 1) return null;
  s += "=".repeat((4 - (s.length % 4)) % 4);
  return base64Head(s) === null ? null : s;
}

const isExtension = (invoice) => String(invoice.specification_id || "").includes("#conformant#");
const xmlAttr = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const short = (s) => (s.length > 40 ? `${s.slice(0, 37)}...` : s);
const stemOf = (id, i) => String(id ?? "").trim().replace(/[^\w.-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || `attachment-${i + 1}`;
const splitName = (name) => {
  const m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(name);
  return [m[1] || name, m[2] || ""];
};

// Set or replace one attribute in an opening tag.
function setAttr(openTag, name, value) {
  const re = new RegExp(`(\\s${name}\\s*=\\s*)("[^"]*"|'[^']*')`);
  if (re.test(openTag)) return openTag.replace(re, `$1"${xmlAttr(value)}"`);
  return openTag.replace(/\s*(\/?)>$/, ` ${name}="${xmlAttr(value)}"$1>`);
}

/**
 * Apply the attachment repairs to XML text.
 * @param {string} text the original file
 * @param {object} invoice the parsed invoice (parseUblInvoice or parseCiiInvoice of `text`)
 * @param {"ubl"|"cii"} syntax
 * @returns {{ xml: string, changes: object[], skipped: string[] }}
 */
export function repairAttachmentsXml(text, invoice, syntax) {
  const { edits, changes, skipped } = planAttachmentRepairs(text, invoice, syntax);
  if (!edits.length) return { xml: text, changes: [], skipped };
  let xml = text;
  for (const e of [...edits].reverse()) xml = xml.slice(0, e.start) + e.value + xml.slice(e.end);
  return { xml, changes, skipped };
}

/**
 * Plan the attachment repairs as text edits on `text`, sorted by position (an insertion before
 * a replacement at the same offset), without applying them. The workspace's safe fixes
 * (pro/fixes.mjs) take the edits as they are; repairAttachmentsXml applies them.
 * @param {string} text @param {object} invoice @param {"ubl"|"cii"} syntax
 * @returns {{ edits: Array<{start: number, end: number, value: string}>, changes: object[], skipped: string[] }}
 */
export function planAttachmentRepairs(text, invoice, syntax) {
  const none = { edits: [], changes: [], skipped: [] };
  const findings = inspectAttachments(invoice);
  if (!findings.length) return none;
  const atts = invoice.attachments;
  const changes = [];
  const skipped = [];

  // Locate each BG-24 block the reader kept, in the same order, on a copy with comments and
  // lines blanked out (same length, so offsets hold on `text`).
  const blank = (m) => m.replace(/[^\n]/g, " ");
  let masked = text.replace(/<!--[\s\S]*?-->/g, blank).replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, blank);
  const lineNames = syntax === "ubl" ? ["InvoiceLine", "CreditNoteLine", "DebitNoteLine"] : ["IncludedSupplyChainTradeLineItem"];
  for (const n of lineNames) masked = masked.replace(tagRe(n), blank);
  let scopeStart = 0;
  let scope = masked;
  if (syntax === "cii") {
    const agreement = tagRe("ApplicableHeaderTradeAgreement", "").exec(masked);
    if (!agreement) return { ...none, skipped: ["The attachments could not be located in the file; they were left as written."] };
    scopeStart = agreement.index;
    scope = agreement[0];
  }
  const blockName = syntax === "ubl" ? "AdditionalDocumentReference" : "AdditionalReferencedDocument";
  const blocks = [...scope.matchAll(tagRe(blockName))]
    .map((m) => ({ start: scopeStart + m.index, prefix: m[1].slice(0, m[1].length - blockName.length), open: scopeStart + m.index + m[0].indexOf(">") + 1, inner: m[3] }))
    .filter((b) => {
      const code = firstChild(b.inner, syntax === "ubl" ? "DocumentTypeCode" : "TypeCode", ["Attachment"])?.value.trim() ?? "";
      return syntax === "ubl" ? code !== "130" : !["50", "130"].includes(code);
    });
  if (blocks.length !== atts.length) {
    return { ...none, skipped: ["The attachments could not be matched to the file one to one; they were left as written."] };
  }

  const flagged = new Set(findings.map((f) => Number(/^\/attachments\/(\d+)$/.exec(f.path || "")?.[1])).filter(Number.isInteger));
  const ext = isExtension(invoice);
  const binName = syntax === "ubl" ? "EmbeddedDocumentBinaryObject" : "AttachmentBinaryObject";
  const plan = atts.map((a, i) => {
    const b = blocks[i];
    const bin = new RegExp(`<(${P}${binName})(\\s[^>]*)?>([\\s\\S]*?)</\\1>`).exec(b.inner);
    return { a, i, b, bin, mime: a.mime == null ? "" : String(a.mime).trim(), filename: a.filename == null ? "" : String(a.filename).trim(), content: a.content, contentChanged: false, mimeChanged: false, nameChanged: false };
  });
  const label = (p) => (p.filename ? `"${p.filename}"` : p.a.id ? `"${p.a.id}"` : `number ${p.i + 1}`);

  for (const p of plan) {
    if (!flagged.has(p.i) || !p.a.embedded || !p.bin) continue;
    // Content first: the MIME code is read from the repaired bytes.
    if (base64Head(p.content) === null) {
      const fixed = normalizeBase64(p.content);
      if (fixed) {
        changes.push({ path: `/attachments/${p.i}/content`, from: short(String(p.content).trim()), to: short(fixed), reason: "The content was base64 in another form (a data: URL prefix, the URL-safe alphabet or missing = padding); written as plain base64, the same bytes." });
        p.content = fixed;
        p.contentChanged = true;
      } else {
        skipped.push(`The attached file ${label(p)} is not base64 in any form we can read back; re-attach it from the original.`);
      }
    }
    const head = base64Head(p.content, 8);
    const seen = head ? sniff(head) : null;
    const lower = p.mime.toLowerCase();
    const alias = lower === "image/jpg" ? "image/jpeg" : lower;
    const mimeBad = !p.mime || (!ALLOWED_MIME.includes(p.mime) && !ext) || (own(MAGIC_OF, p.mime) && head && !starts(head, own(MAGIC_OF, p.mime)));
    if (mimeBad) {
      let to = null;
      let why = "";
      if (seen) { to = seen; why = `The content starts with the ${seen === "application/pdf" ? "%PDF" : seen === "image/png" ? "PNG" : "JPEG"} signature, so it is ${seen}.`; }
      else if (ALLOWED_MIME.includes(alias) && alias !== p.mime && !(own(MAGIC_OF, alias) && head && !starts(head, own(MAGIC_OF, alias)))) {
        to = alias; why = alias === lower && p.mime !== lower ? "MIME codes are lower case (EN 16931 BR-CL-24)." : "The registered type is image/jpeg (BR-CL-24); image/jpg is refused.";
      }
      if (to && to !== p.mime) {
        changes.push({ path: `/attachments/${p.i}/mime`, from: p.mime || null, to, reason: why });
        p.mime = to;
        p.mimeChanged = true;
      } else if (!to) {
        skipped.push(`The attached file ${label(p)}'s type cannot be read from its content${head && head[0] === 0x50 && head[1] === 0x4b ? " (a ZIP container: Excel, OpenDocument, Word or a plain ZIP)" : ""}; its MIME code was left as written.`);
      }
    }
  }

  // File names: a missing one from the reference, then every collision (exact or by case) renamed.
  const used = new Set(plan.filter((p) => p.a.embedded && p.filename).map((p) => p.filename.toLowerCase()));
  const taken = new Set();
  for (const p of plan) {
    if (!p.a.embedded || !p.bin) continue;
    if (!p.filename && flagged.has(p.i)) {
      const extension = own(EXT, p.mime);
      const stem = stemOf(p.a.id, p.i);
      let name = extension && !stem.toLowerCase().endsWith(`.${extension}`) ? `${stem}.${extension}` : stem;
      for (let k = 2; used.has(name.toLowerCase()); k += 1) name = extension ? `${stem}-${k}.${extension}` : `${stem}-${k}`;
      used.add(name.toLowerCase());
      changes.push({ path: `/attachments/${p.i}/filename`, from: null, to: name, reason: "Every attached file needs a file name; this one is made from the document reference (BT-122) and the file type." });
      p.filename = name;
      p.nameChanged = true;
    }
    if (!p.filename) continue;
    const key = p.filename.toLowerCase();
    if (taken.has(key)) {
      const [stem, dot] = splitName(p.filename);
      let name = p.filename;
      for (let k = 2; used.has(name.toLowerCase()) || taken.has(name.toLowerCase()); k += 1) name = `${stem}-${k}${dot}`;
      used.add(name.toLowerCase());
      changes.push({ path: `/attachments/${p.i}/filename`, from: p.filename, to: name, reason: "Two attached files had the same name (or names differing only in case): XRechnung BR-DE-22 refuses it, and a receiver saving both on Windows or macOS keeps one." });
      p.filename = name;
      p.nameChanged = true;
    }
    taken.add(p.filename.toLowerCase());
  }

  const edits = [];
  for (const p of plan) {
    if (p.bin && (p.contentChanged || p.mimeChanged || p.nameChanged)) {
      const elStart = p.b.open + p.bin.index;
      const tag = p.bin[1];
      let open = `<${tag}${p.bin[2] || ""}>`;
      if (p.mimeChanged) open = setAttr(open, "mimeCode", p.mime);
      if (p.nameChanged) open = setAttr(open, "filename", p.filename);
      const body = p.contentChanged ? p.content : text.slice(elStart + p.bin[0].indexOf(">") + 1, elStart + p.bin[0].length - `</${tag}>`.length);
      edits.push({ start: elStart, end: elStart + p.bin[0].length, value: `${open}${body}</${tag}>` });
    }
    if (syntax === "cii" && flagged.has(p.i) && p.a.type_code !== "916") {
      if (p.a.type_code) {
        skipped.push(`Supporting document ${label(p)} has TypeCode ${p.a.type_code}; it was left as written (another code may mean another kind of document).`);
        continue;
      }
      // ReferencedDocumentType order: IssuerAssignedID, URIID, LineID, TypeCode, Name,
      // AttachmentBinaryObject, ReferenceTypeCode, FormattedIssueDateTime.
      const after = ["Name", binName, "ReferenceTypeCode", "FormattedIssueDateTime"]
        .map((n) => new RegExp(`<${P}${n}[\\s>/]`).exec(p.b.inner)?.index)
        .filter((x) => x !== undefined);
      const at = p.b.open + (after.length ? Math.min(...after) : p.b.inner.length);
      edits.push({ start: at, end: at, value: `<${p.b.prefix}TypeCode>916</${p.b.prefix}TypeCode>` });
      changes.push({ path: `/attachments/${p.i}/type_code`, from: null, to: "916", reason: "The EN 16931 CII binding reads a supporting document (BG-24) from AdditionalReferencedDocument with TypeCode 916." });
    }
  }
  if (!edits.length) return { edits: [], changes: [], skipped };
  return { edits: edits.sort((x, y) => x.start - y.start || x.end - y.end), changes, skipped };
}

/**
 * Fold the attachment pass into the amounts pass's result.
 * @param {object} amounts the result of the arithmetic repair, run on `att.xml`
 * @param {{changes: object[], skipped: string[]}} att
 * @param {() => object[]} before the findings on the original file (called only when they differ)
 */
export function withAttachments(amounts, att, before) {
  if (!att.changes.length && !att.skipped.length) return amounts;
  return {
    ...amounts,
    changes: [...att.changes, ...amounts.changes],
    skipped: [...att.skipped, ...amounts.skipped],
    before: att.changes.length ? before() : amounts.before,
    repaired: att.changes.length > 0 || amounts.repaired,
  };
}
