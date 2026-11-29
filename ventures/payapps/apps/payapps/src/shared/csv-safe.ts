// CSV text that a spreadsheet opens as text, never as a formula. A cell starting with =, +, -, @, a tab or
// a carriage return is run by Excel, Sheets and LibreOffice when the file is opened (OWASP "CSV
// Injection"), so a job, line or worker name typed as `=HYPERLINK(...)` would become a live link or a
// formula in the person's spreadsheet. Such text gets a leading apostrophe; a plain number such as
// "-12.50" stays a number.
//
// Use it for a CSV a person opens in a spreadsheet. A file built only for another system's importer
// (Trimble Pay's template, Illinois' CTP Full Import) keeps its text exactly, since the importer would
// store the apostrophe as part of the value.

const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/** The text with a leading apostrophe when a spreadsheet would run it as a formula. */
export function formulaSafe(s: string): string {
  return FORMULA_START.test(s) && !PLAIN_NUMBER.test(s) ? `'${s}` : s;
}
