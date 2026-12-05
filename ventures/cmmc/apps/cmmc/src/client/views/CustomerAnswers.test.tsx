// @vitest-environment happy-dom
import { customerAnswers } from "@shared/customer-answers";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CustomerAnswersCard } from "./CustomerAnswers";

afterEach(() => vi.unstubAllGlobals());

describe("CustomerAnswersCard", () => {
  it("shows each answer with its source, what to fix, and both downloads", async () => {
    const data = customerAnswers({
      today: "2026-12-01",
      orgName: "Acme",
      legalName: "",
      cageCode: "",
      targetLevel: 2,
      affirmations: [],
      workspaceScore: null,
      sspImplemented: false,
      poam: [],
      providers: [],
      suppliers: [],
      incidentPlan: null,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        expect(url).toBe("/api/orgs/org_1/customer-answers");
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CustomerAnswersCard orgId="org_1" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Legal name and CAGE code")).toBeTruthy();
    expect(screen.getByText(`${data.open} answers need a look before you send them.`)).toBeTruthy();
    expect(screen.getByText("Add the legal name and CAGE code in Settings.")).toBeTruthy();
    expect(screen.getAllByText("Not recorded").length).toBeGreaterThan(0);
    expect(
      screen.getByText("Download for the prime (Word)").closest("a")?.getAttribute("href"),
    ).toBe("/api/orgs/org_1/customer-answers.docx");
    expect(
      screen.getByText("Download with sources and to-dos (CSV)").closest("a")?.getAttribute("href"),
    ).toBe("/api/orgs/org_1/customer-answers.csv");
  });
});
