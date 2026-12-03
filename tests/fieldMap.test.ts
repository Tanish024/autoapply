import { describe, expect, it } from "vitest";
import { matchProfileField, splitFullName } from "../src/lib/fieldMap";
import { DEFAULT_PROFILE } from "../src/lib/storage";
import type { Profile } from "../src/types";

const PROFILE: Profile = {
  ...DEFAULT_PROFILE,
  fullName: "Ada Lovelace",
  email: "ada@example.com",
  phone: "555-0199",
  links: {
    portfolioUrl: "https://ada.dev",
    githubUrl: "https://github.com/ada",
    otherUrls: ["https://www.linkedin.com/in/ada"]
  },
  workAuthorization: "Authorized to work in the US",
  noticePeriod: "2 weeks",
  expectedSalary: "150000",
  yearsOfExperience: "5"
};

describe("fieldMap", () => {
  it("splits full names into first and last name", () => {
    expect(splitFullName("Ada Lovelace")).toEqual({ firstName: "Ada", lastName: "Lovelace" });
    expect(splitFullName("Cher")).toEqual({ firstName: "Cher", lastName: "" });
  });

  it("matches ATS field descriptors to Profile values", () => {
    expect(matchProfileField("First Name *", PROFILE)?.value).toBe("Ada");
    expect(matchProfileField("Last Name *", PROFILE)?.value).toBe("Lovelace");
    expect(matchProfileField("GitHub Profile", PROFILE)?.value).toBe("https://github.com/ada");
    expect(matchProfileField("Notice Period", PROFILE)?.value).toBe("2 weeks");
    expect(matchProfileField("Expected Salary", PROFILE)?.value).toBe("150000");
    expect(matchProfileField("How did you hear about us?", PROFILE)?.value).toBe("Job Board");
    expect(matchProfileField("Are you legally authorized to work?", PROFILE)?.value).toBe(
      "Authorized to work in the US"
    );
    expect(matchProfileField("Will you now or in the future require sponsorship?", PROFILE)?.value).toBe(
      "No"
    );
  });
});
