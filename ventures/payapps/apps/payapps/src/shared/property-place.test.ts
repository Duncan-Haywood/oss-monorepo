import { describe, expect, it } from "vitest";
import { projectSchema, updateProjectSchema } from "./api/schemas";
import { countyName, newJobPlace, propertyPlacePrefill } from "./property-place";

describe("countyName", () => {
  it("keeps the name the forms print before their own word County", () => {
    expect(countyName("Travis County")).toBe("Travis");
    expect(countyName("  fulton county. ")).toBe("fulton");
    expect(countyName("Maricopa")).toBe("Maricopa");
    expect(countyName("Orleans Parish")).toBe("Orleans Parish");
    expect(countyName("")).toBe("");
  });
});

describe("the job's county and city on the PATCH", () => {
  it("saves the county without 'County' and clears a blank", () => {
    expect(
      updateProjectSchema.parse({ propertyCounty: "Travis County", propertyCity: " Austin " }),
    ).toMatchObject({ propertyCounty: "Travis", propertyCity: "Austin" });
    expect(updateProjectSchema.parse({ propertyCounty: "  ", propertyCity: "" })).toMatchObject({
      propertyCounty: null,
      propertyCity: null,
    });
    expect(updateProjectSchema.parse({ propertyCounty: null })).toMatchObject({
      propertyCounty: null,
    });
    // Not sent: not changed.
    expect("propertyCounty" in updateProjectSchema.parse({ name: "Job" })).toBe(false);
  });
});

describe("propertyPlacePrefill", () => {
  it("fills every county and city blank the forms use, and nothing unset", () => {
    expect(propertyPlacePrefill({ propertyCounty: "Fulton", propertyCity: "Atlanta" })).toEqual({
      county: "Fulton",
      propertyCounty: "Fulton",
      cityOrTown: "Atlanta",
    });
    expect(propertyPlacePrefill({ propertyCounty: null, propertyCity: null })).toEqual({});
  });
});

describe("the new-job form's state, county and city", () => {
  it("sends the state upper-cased and blanks as null", () => {
    expect(newJobPlace({ state: " ga ", county: " Fulton County ", city: " Atlanta " })).toEqual({
      location: null,
      lienState: "GA",
      propertyCounty: "Fulton County",
      propertyCity: "Atlanta",
    });
    expect(newJobPlace({ state: "", county: " ", city: "" })).toEqual({
      location: null,
      lienState: null,
      propertyCounty: null,
      propertyCity: null,
    });
  });

  it("sends the street address as the job's location, trimmed, a blank as null", () => {
    const place = (address: string) => newJobPlace({ address, state: "", county: "", city: "" });
    expect(place("  1200 Peachtree St NE ").location).toBe("1200 Peachtree St NE");
    expect(place("   ").location).toBeNull();
  });

  it("refuses a state that is not two letters, in words", () => {
    expect(() => newJobPlace({ state: "Georgia", county: "", city: "" })).toThrow(/two-letter/);
    expect(() => newJobPlace({ state: "G1", county: "", city: "" })).toThrow(/two-letter/);
  });

  it("is what the create schema accepts, the county saved without 'County'", () => {
    const body = {
      name: "Harbor Lofts",
      gcName: "Example Builders",
      originalContractSumCents: 100,
      ...newJobPlace({
        address: " 1200 Peachtree St NE ",
        state: "ga",
        county: "Fulton County",
        city: "Atlanta",
      }),
    };
    expect(projectSchema.parse(body)).toMatchObject({
      location: "1200 Peachtree St NE",
      lienState: "GA",
      propertyCounty: "Fulton",
      propertyCity: "Atlanta",
    });
  });
});
