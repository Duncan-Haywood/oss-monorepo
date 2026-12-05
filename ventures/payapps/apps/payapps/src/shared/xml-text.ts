// Text for an element of the state certified payroll files (wa-cpr, ny-cpr, ca-ecpr).
//
// XML 1.0 cannot carry most C0 control characters or U+FFFE/U+FFFF at all, not even as character
// references, so one in a name or address makes the whole file unreadable to the agency's parser.
// Word's soft line break (U+000B) arrives that way when someone pastes an address. Each becomes a
// space, so the field keeps its length (the length checks run on the typed text) and words stay apart.

// biome-ignore lint/suspicious/noControlCharactersInRegex: replacing them is the point
const NOT_XML_10 = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;

export function xmlText(s: string): string {
  return s
    .replace(NOT_XML_10, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
