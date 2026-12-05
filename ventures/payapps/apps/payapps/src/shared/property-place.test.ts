import { describe, expect, it } from "vitest";
import { projectSchema, updateProjectSchema } from "./api/schemas";
import { countyName, jobAddress, newJobPlace, propertyPlacePrefill } from "./property-place";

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

describe("jobAddress", () => {
  it("adds the city or town and the state to the street address", () => {
    expect(jobAddress({ location: "12 Elm St", propertyCity: "Atlanta", lienState: "GA" })).toBe(
      "12 Elm St, Atlanta, GA",
    );
    expect(jobAddress({ location: " 12 Elm St ", propertyCity: null, lienState: "ga" })).toBe(
      "12 Elm St, GA",
    );
    expect(jobAddress({ location: "12 Elm St", propertyCity: null, lienState: null })).toBe(
      "12 Elm St",
    );
  });

  it("does not repeat a part the typed address already names", () => {
    expect(
      jobAddress({
        location: "12 Elm St, Atlanta GA 30303",
        propertyCity: "atlanta",
        lienState: "GA",
      }),
    ).toBe("12 Elm St, Atlanta GA 30303");
    expect(
      jobAddress({
        location: "4 Oak Rd, Salt Lake City",
        propertyCity: "Salt  Lake City",
        lienState: "UT",
      }),
    ).toBe("4 Oak Rd, Salt Lake City, UT");
  });

  it("matches whole words only, so a street named for a town still gets the town", () => {
    // "Gaston" holds "GA" and "Macon Rd" holds "Macon", but neither names the town or the state.
    expect(jobAddress({ location: "9 Gaston Ave", propertyCity: "Macon", lienState: "GA" })).toBe(
      "9 Gaston Ave, Macon, GA",
    );
    expect(
      jobAddress({ location: "9 Maconville Rd", propertyCity: "Macon", lienState: "GA" }),
    ).toBe("9 Maconville Rd, Macon, GA");
  });

  it("never builds an address from the town alone, and drops a state that is not a code", () => {
    expect(jobAddress({ location: null, propertyCity: "Atlanta", lienState: "GA" })).toBeNull();
    expect(jobAddress({ location: "  ", propertyCity: "Atlanta", lienState: "GA" })).toBeNull();
    expect(jobAddress({ location: "12 Elm St", propertyCity: "", lienState: "Georgia" })).toBe(
      "12 Elm St",
    );
  });

  it("treats regex characters in a town's name as text", () => {
    expect(
      jobAddress({ location: "1 Main St", propertyCity: "St. Paul (East)", lienState: "MN" }),
    ).toBe("1 Main St, St. Paul (East), MN");
  });
});
