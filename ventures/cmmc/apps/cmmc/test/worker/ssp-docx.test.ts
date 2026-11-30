// The SSP as a Word document: the download, its content matching the Markdown SSP, and tenant isolation.
import { unzip } from "@shared/xlsx";
import { describe, expect, it } from "vitest";
import { api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function documentXml(res: Response) {
  const entry = unzip(new Uint8Array(await res.arrayBuffer())).get("word/document.xml");
  expect(entry).toBeDefined();
  return new TextDecoder().decode(await (entry as () => Promise<Uint8Array>)());
}

describe("GET /ssp/download.docx", () => {
  it("downloads the same SSP as a .docx", async () => {
    const t = await setupTenant();
    const res = await api(path(t, "/ssp/download.docx?level=2"), { as: t.userId });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(res.headers.get("content-disposition")).toContain('filename="ssp-level-2.docx"');
    expect(res.headers.get("cache-control")).toContain("no-store");
    const xml = await documentXml(res);
    expect(xml).toContain("System Security Plan");
    expect(xml).toContain("not a CMMC certification");
    expect(xml.match(/<w:pStyle w:val="Heading3"\/>/g)).toHaveLength(110);

    const l1 = await api(path(t, "/ssp/download.docx?level=1"), { as: t.userId });
    expect(l1.headers.get("content-disposition")).toContain("ssp-level-1.docx");
    expect((await documentXml(l1)).match(/<w:pStyle w:val="Heading3"\/>/g)).toHaveLength(15);
  });

  it("is refused to someone outside the company", async () => {
    const t = await setupTenant();
    const outsider = await createTestUser("Outsider");
    const res = await api(path(t, "/ssp/download.docx"), { as: outsider.id });
    expect([403, 404]).toContain(res.status);
  });
});
