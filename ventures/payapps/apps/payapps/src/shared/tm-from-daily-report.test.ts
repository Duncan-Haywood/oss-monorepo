import { describe, expect, it } from "vitest";
import { MAX_TM_LINES, ticketCrewFromReport } from "./tm-tickets";

describe("ticketCrewFromReport", () => {
  it("takes the own crew lines and names the other companies", () => {
    const r = ticketCrewFromReport([
      { company: null, trade: " Electrician ", workers: 3, hoursEach: 8 },
      { company: "Acme Builders", trade: "Laborer", workers: 2, hoursEach: 8 },
      { company: "  ", trade: "Apprentice", workers: 1, hoursEach: 7.5 },
      { company: "Acme Builders", trade: "Carpenter", workers: 1, hoursEach: 4 },
      { company: "Valley Drywall", trade: "Taper", workers: 2, hoursEach: 6 },
    ]);
    expect(r.labor).toEqual([
      { trade: "Electrician", workers: 3, hoursEach: 8, rateCents: null },
      { trade: "Apprentice", workers: 1, hoursEach: 7.5, rateCents: null },
    ]);
    expect(r.manHours).toBe(31.5);
    expect(r.otherCompanies).toEqual(["Acme Builders", "Valley Drywall"]);
  });

  it("gives nothing for a report with only other companies or empty lines", () => {
    const r = ticketCrewFromReport([
      { company: "Acme Builders", trade: "Laborer", workers: 2, hoursEach: 8 },
      { company: null, trade: "", workers: 2, hoursEach: 8 },
      { company: null, trade: "Electrician", workers: 0, hoursEach: 8 },
      { company: null, trade: "Electrician", workers: 2, hoursEach: 0 },
    ]);
    expect(r.labor).toEqual([]);
    expect(r.manHours).toBe(0);
    expect(r.otherCompanies).toEqual(["Acme Builders"]);
  });

  it("holds the ticket's line limit", () => {
    const crew = Array.from({ length: MAX_TM_LINES + 5 }, (_, i) => ({
      company: null,
      trade: `Trade ${i}`,
      workers: 1,
      hoursEach: 1,
    }));
    expect(ticketCrewFromReport(crew).labor).toHaveLength(MAX_TM_LINES);
  });
});
