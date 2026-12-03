// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import greenhouseHtml from "./fixtures/greenhouse.html?raw";
import leverHtml from "./fixtures/lever.html?raw";
import ashbyHtml from "./fixtures/ashby.html?raw";
import wellfoundHtml from "./fixtures/wellfound.html?raw";
import {
  ashbyAdapter,
  greenhouseAdapter,
  leverAdapter,
  wellfoundAdapter
} from "../src/content/adapters";
import { fillWithFallback } from "../src/content/adapters/base";
import { DEFAULT_PROFILE } from "../src/lib/storage";
import type { Profile, StoredResume } from "../src/types";

const PROFILE: Profile = {
  ...DEFAULT_PROFILE,
  fullName: "Ada Lovelace",
  email: "ada@example.com",
  phone: "555-0199",
  location: "San Francisco",
  links: {
    portfolioUrl: "https://ada.dev",
    githubUrl: "https://github.com/ada",
    otherUrls: []
  },
  skills: ["TypeScript", "React", "Python", "PostgreSQL"],
  workAuthorization: "Authorized to work",
  noticePeriod: "2 weeks",
  expectedSalary: "$160,000",
  yearsOfExperience: "5",
  eeo: {
    gender: "Decline to answer",
    ethnicity: "Decline to answer",
    veteranStatus: "Decline to answer",
    disabilityStatus: "Decline to answer"
  }
};

const RESUME: StoredResume = {
  id: "r1",
  label: "Full Stack",
  fileName: "ada-resume.pdf",
  base64Data: btoa("%PDF-1.4"),
  extractedText: "Ada Lovelace",
  isDefault: true,
  uploadedAt: "2026-12-03T00:00:00Z"
};

const FIXTURES: Record<string, string> = {
  "greenhouse.html": greenhouseHtml,
  "lever.html": leverHtml,
  "ashby.html": ashbyHtml,
  "wellfound.html": wellfoundHtml
};

/** Loads an HTML fixture file into jsdom document. */
function loadFixture(name: string): void {
  document.documentElement.innerHTML = FIXTURES[name];
}

describe("site adapters against HTML fixtures", () => {
  it("Greenhouse: detects, extracts job, fills standard + custom + EEO fields", () => {
    loadFixture("greenhouse.html");
    expect(greenhouseAdapter.detect("https://boards.greenhouse.io/acme/jobs/1", document)).toBe(true);
    expect(greenhouseAdapter.detect("https://job-boards.greenhouse.io/acme/jobs/1", document)).toBe(true);

    const job = greenhouseAdapter.extractJob(document, "https://boards.greenhouse.io/acme/jobs/1");
    expect(job?.title).toBe("Senior Full Stack Engineer");
    expect(job?.company).toBe("Acme Robotics");
    expect(job?.description).toContain("TypeScript and React");

    const result = greenhouseAdapter.fill(document, PROFILE, RESUME);
    expect(result.filledCount).toBeGreaterThanOrEqual(5);
    expect((document.getElementById("first_name") as HTMLInputElement).value).toBe("Ada");
    expect((document.getElementById("last_name") as HTMLInputElement).value).toBe("Lovelace");
    expect((document.getElementById("notice") as HTMLInputElement).value).toBe("2 weeks");
    expect((document.getElementById("eeo_gender") as HTMLSelectElement).value).toBe("decline");
    expect((document.getElementById("eeo_veteran") as HTMLSelectElement).value).toBe("decline");
  });

  it("Lever: detects, extracts job, fills single Full name field", () => {
    loadFixture("lever.html");
    expect(leverAdapter.detect("https://jobs.lever.co/nimbus/123", document)).toBe(true);

    const job = leverAdapter.extractJob(document, "https://jobs.lever.co/nimbus/123");
    expect(job?.title).toBe("Staff Backend Engineer");
    expect(job?.company).toBe("Nimbus AI");
    expect(job?.description).toContain("Python and PostgreSQL");

    const result = leverAdapter.fill(document, PROFILE, RESUME);
    expect(result.filledCount).toBeGreaterThanOrEqual(3);
    expect((document.getElementById("lever_name") as HTMLInputElement).value).toBe("Ada Lovelace");
    expect((document.getElementById("lever_email") as HTMLInputElement).value).toBe("ada@example.com");
    expect((document.getElementById("lever_github") as HTMLInputElement).value).toBe("https://github.com/ada");
  });

  it("Ashby: detects, extracts job, fills application fields", () => {
    loadFixture("ashby.html");
    expect(ashbyAdapter.detect("https://jobs.ashbyhq.com/orbit/123", document)).toBe(true);

    const job = ashbyAdapter.extractJob(document, "https://jobs.ashbyhq.com/orbit/123");
    expect(job?.title).toBe("Product Engineer");
    expect(job?.company).toBe("Orbit Labs");
    expect(job?.description).toContain("GraphQL");

    const result = ashbyAdapter.fill(document, PROFILE, RESUME);
    expect(result.filledCount).toBeGreaterThanOrEqual(3);
    expect((document.getElementById("ashby_name") as HTMLInputElement).value).toBe("Ada Lovelace");
    expect((document.getElementById("ashby_salary") as HTMLInputElement).value).toBe("$160,000");
  });

  it("Wellfound: detects, extracts job, fills modal fields and cover note box", () => {
    loadFixture("wellfound.html");
    expect(wellfoundAdapter.detect("https://wellfound.com/jobs/123", document)).toBe(true);

    const job = wellfoundAdapter.extractJob(document, "https://wellfound.com/jobs/123");
    expect(job?.title).toBe("Founding Engineer");
    expect(job?.company).toBe("Spark Ventures");
    expect(job?.description).toContain("React + Node.js");

    const result = wellfoundAdapter.fill(document, PROFILE, RESUME);
    expect(result.filledCount).toBeGreaterThanOrEqual(3);
    expect((document.getElementById("wf_name") as HTMLInputElement).value).toBe("Ada Lovelace");
    expect((document.getElementById("wf_note") as HTMLTextAreaElement).value).toContain("Ada Lovelace");
    expect((document.getElementById("wf_note") as HTMLTextAreaElement).value).toContain("TypeScript");
  });

  it("falls back to generic engine when site adapter postFill throws", () => {
    loadFixture("ashby.html");
    const result = fillWithFallback(
      document,
      PROFILE,
      RESUME,
      ashbyAdapter,
      () => {
        throw new Error("Simulated adapter failure");
      }
    );
    expect(result.platform).toBe("ashby");
    expect((document.getElementById("ashby_email") as HTMLInputElement).value).toBe("ada@example.com");
  });
});
