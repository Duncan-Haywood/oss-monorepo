// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KeptArtifactsPanel, sha256OfFile, sizeLabel } from "./KeptArtifacts";

// SHA-256 of the three bytes "abc" (FIPS 180-4, appendix B.1 test vector).
const ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

afterEach(() => vi.unstubAllGlobals());

describe("sha256OfFile", () => {
  it("matches the FIPS 180-4 test vector", async () => {
    expect(await sha256OfFile(new Blob(["abc"]))).toBe(ABC);
  });
  it("refuses a file over 2 GB before reading it", async () => {
    const huge = { size: 3 * 1024 ** 3, arrayBuffer: vi.fn() } as unknown as Blob;
    await expect(sha256OfFile(huge)).rejects.toThrow(/over 2 GB/);
    expect(huge.arrayBuffer).not.toHaveBeenCalled();
  });
});

describe("sizeLabel", () => {
  it("rounds small files up to 1 KB and shows MB above a megabyte", () => {
    expect(sizeLabel(3)).toBe("1 KB");
    expect(sizeLabel(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});

describe("KeptArtifactsPanel", () => {
  it("sends the name, size and hash, never the file", async () => {
    const bodies: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        expect(url).toBe("/api/orgs/org_1/evidence/kept");
        bodies.push(String(init.body));
        return new Response(JSON.stringify({ id: "kpa_1" }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );
    const onChange = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <KeptArtifactsPanel
          orgId="org_1"
          controlId="AC.L2-3.1.1"
          items={[]}
          canEdit
          onChange={onChange}
        />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("File to hash"), {
      target: { files: [new File(["abc"], "drawing.pdf", { type: "application/pdf" })] },
    });
    await waitFor(() => expect(screen.getByTestId("kept-hash").textContent).toContain(ABC));
    fireEvent.change(screen.getByLabelText("Where it is kept"), {
      target: { value: "Engineering server" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Record the hash" }));
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(JSON.parse(bodies[0] ?? "{}")).toEqual({
      fileName: "drawing.pdf",
      sizeBytes: 3,
      sha256: ABC,
      controlId: "AC.L2-3.1.1",
      keptAt: "Engineering server",
    });
  });
});
