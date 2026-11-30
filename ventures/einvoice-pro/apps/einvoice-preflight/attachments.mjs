// INV-073 and INV-074 (2026-11-30): attached supporting documents (BG-24), the time sheet, the
// measurement sheet (Aufmaß) or the delivery note a paper invoice carried as extra pages.
//
// Before this the built-in checks read no attachment at all: of 12 attachment mistakes measured
// in anhang-bench.mjs (e-rechnung-anhang.html), the official rules refused 8 and the built-in
// checks none, so a check without the official rules passed files the receiver rejects.
//
// INV-073 (blocking) mirrors what the official rules refuse: a MIME code outside the EN 16931
// list (BR-CL-24, so "image/jpg", "application/PDF", Word and ZIP are all refused), an embedded
// file with no MIME code or no file name (the CII and UBL bindings require both), a document with
// no reference (BR-52), and, under XRechnung, two files with the same name (BR-DE-22).
//
// INV-074 (warning) is what no official rule sees, because no rule opens the attachment: content
// that is not valid base64, content whose first bytes do not match its MIME code (a Word file sent
// as application/pdf), two file names that differ only in case (one overwrites the other when the
// receiver saves both on Windows or macOS), and, in CII, a document with no TypeCode 916, which the
// EN 16931 binding needs to read it as a supporting document at all.
//
// Only for EN 16931 files (BT-24 starting urn:cen.eu:en16931): other specifications use the same
// XML element for other things (ZATCA's QR code and previous-invoice hash are text/plain). The MIME
// list is not applied to an extension (BT-24 with #conformant#): the XRechnung extension (BR-DEX-01),
// Factur-X EXTENDED and EXTENDED-CTC-FR allow XML and more, by their own rules.

export const ALLOWED_MIME = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.oasis.opendocument.spreadsheet",
];

// The first bytes each allowed binary type starts with. CSV has none.
const MAGIC = {
  "application/pdf": [[0x25, 0x50, 0x44, 0x46]], // %PDF
  "image/png": [[0x89, 0x50, 0x4e, 0x47]],
  "image/jpeg": [[0xff, 0xd8, 0xff]],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [[0x50, 0x4b, 0x03, 0x04]], // a ZIP container
  "application/vnd.oasis.opendocument.spreadsheet": [[0x50, 0x4b, 0x03, 0x04]],
};

const describe = (bytes) => {
  if (!bytes.length) return "empty";
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return "a ZIP container (a Word, Excel or ZIP file)";
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "a PDF";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "a JPEG image";
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "a PNG image";
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return "an old Office file (.doc or .xls)";
  return "something else";
};

/** The first bytes of base64 text, or null when the text is not valid base64. */
export function base64Head(text, count = 8) {
  const clean = String(text ?? "").replace(/\s+/g, "");
  if (!clean || clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) return null;
  // The whole text is valid base64, so any prefix whose length is a multiple of 4 is too.
  const binary = globalThis.atob(clean.slice(0, Math.ceil(count / 3) * 4));
  return Array.from(binary.slice(0, count), (c) => c.charCodeAt(0));
}

const isEn16931 = (invoice) => typeof invoice.specification_id === "string" && invoice.specification_id.trim().startsWith("urn:cen.eu:en16931");
const isExtension = (invoice) => String(invoice.specification_id || "").includes("#conformant#");
const isXRechnung = (invoice) => /xrechnung/i.test(String(invoice.specification_id || ""));

export function inspectAttachments(invoice) {
  if (!invoice || typeof invoice !== "object" || !Array.isArray(invoice.attachments) || !isEn16931(invoice)) return [];
  const findings = [];
  const block = (i, message, fix) => findings.push({ rule: "INV-073", message, fix, path: `/attachments/${i}` });
  const warn = (i, message, fix) => findings.push({ rule: "INV-074", severity: "warning", message, fix, path: `/attachments/${i}` });
  const names = new Map();
  invoice.attachments.forEach((a, i) => {
    const label = a.filename ? `"${a.filename}"` : a.id ? `"${a.id}"` : `number ${i + 1}`;
    if (!String(a.id ?? "").trim()) {
      block(i, `Supporting document ${label} has no document reference (BT-122, EN 16931 BR-52); the official rules reject it.`, "Give every attached or linked document an identifier, for example Stundenzettel-KW47.");
    }
    if (a.syntax === "cii" && a.type_code !== "916") {
      warn(i, `Supporting document ${label} has ${a.type_code ? `TypeCode ${a.type_code}` : "no TypeCode"}; the EN 16931 CII binding reads a supporting document (BG-24) only from AdditionalReferencedDocument with TypeCode 916, so a receiver may not show it.`, "Add <ram:TypeCode>916</ram:TypeCode> after the document's IssuerAssignedID (and its URIID, if any).");
    }
    if (!a.embedded) return;
    const mime = a.mime == null ? null : String(a.mime).trim();
    if (mime === null || mime === "") {
      block(i, `The attached file ${label} has no MIME code (mimeCode); the official rules reject it.`, `Add mimeCode, one of ${ALLOWED_MIME.join(", ")}.`);
    } else if (!ALLOWED_MIME.includes(mime) && !isExtension(invoice)) {
      const hint = mime.toLowerCase() === "image/jpg" ? " (the registered type is image/jpeg)" : ALLOWED_MIME.includes(mime.toLowerCase()) ? ` (write it in lower case: ${mime.toLowerCase()})` : "";
      block(i, `The attached file ${label} has MIME code "${mime}", which EN 16931 does not allow (BR-CL-24)${hint}; the official rules reject the whole invoice.`, `Use one of ${ALLOWED_MIME.join(", ")}: save a Word report or photos as PDF, and send a ZIP's contents as separate files.`);
    }
    const filename = a.filename == null ? "" : String(a.filename).trim();
    if (!filename) {
      block(i, `The attached file ${label} has no file name (filename); the official rules reject it.`, "Add filename, for example stundenzettel-kw47.pdf, different for every attachment.");
    } else {
      const key = filename.toLowerCase();
      if (!names.has(key)) names.set(key, []);
      names.get(key).push([i, filename]);
    }
    const head = base64Head(a.content);
    if (head === null) {
      warn(i, `The attached file ${label} is not valid base64, so the receiver cannot open it. No official rule checks this.`, "Re-attach the file from its original; let the software encode it rather than pasting or editing the text.");
    } else if (mime && MAGIC[mime] && !MAGIC[mime].some((sig) => sig.every((b, k) => head[k] === b))) {
      warn(i, `The attached file ${label} is marked ${mime} but its content is ${describe(head)}. No official rule opens the file, so it passes, and the receiver cannot open it as ${mime}.`, `Convert the file to the type it claims (for example save it as PDF), or give the MIME code of what it is if that type is allowed.`);
    }
  });
  for (const group of names.values()) {
    if (group.length < 2) continue;
    const exact = new Set(group.map(([, n]) => n)).size < group.length;
    const shown = [...new Set(group.map(([, n]) => `"${n}"`))].join(" and ");
    if (exact && isXRechnung(invoice)) {
      block(group[1][0], `Two attached files are named ${shown} (XRechnung BR-DE-22); the official rules reject it.`, "Give every attachment its own file name, for example stundenzettel-kw47.pdf and stundenzettel-kw48.pdf.");
    } else {
      warn(group[1][0], `Two attached files are named ${shown}${exact ? "" : ", which differ only in upper and lower case"}. ${exact ? "" : "The official rules let it through, but "}a receiver saving both on Windows or macOS keeps only one.`, "Give every attachment a file name that differs in more than case.");
    }
  }
  return findings;
}
