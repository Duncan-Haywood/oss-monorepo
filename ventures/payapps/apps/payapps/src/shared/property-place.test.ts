import { describe, expect, it } from "vitest";
import { updateProjectSchema } from "./api/schemas";
import { countyName, propertyPlacePrefill } from "./property-place";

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
