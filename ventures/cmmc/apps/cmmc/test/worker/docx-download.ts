// Shared check for a document downloaded as Word (src/shared/docx.ts): the type, the file name, and
// the words the Markdown version carries, read back out of word/document.xml.
import { unzip } from "@shared/xlsx";
import { expect } from "vitest";

// One pass, so "&amp;lt;" decodes to "&lt;", not "<".
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"' };

export async function expectDocx(res: Response, filename: string, words: string[]) {
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe(
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  expect(res.headers.get("content-disposition")).toContain(`filename="${filename}"`);
  expect(res.headers.get("cache-control")).toContain("no-store");
  const files = unzip(new Uint8Array(await res.arrayBuffer()));
  const entry = files.get("word/document.xml");
  expect(entry).toBeDefined();
  const xml = new TextDecoder().decode(await (entry as () => Promise<Uint8Array>)());
  // Each run's text, joined, so a phrase split over bold and plain runs still matches.
  const text = [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)]
    .map((m) => m[1])
    .join("")
    .replace(/&(amp|lt|gt|quot);/g, (_, e: string) => ENTITIES[e] ?? "");
  for (const w of words) expect(text).toContain(w);
  expect(files.has("word/footer1.xml")).toBe(true);
  return text;
}
