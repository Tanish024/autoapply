// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import wellfoundSearchHtml from "./fixtures/wellfound-search.html?raw";
import {
  driveWellfoundFilters,
  scoreWellfoundCardsOnPage
} from "../src/content/wellfound";
import { ActionPacer, detectSafetyBlocker } from "../src/lib/pacing";
import { DEFAULT_PROFILE, DEFAULT_SEARCH_PREFERENCES } from "../src/lib/storage";
import type { Profile, SearchPreferences, StoredResume } from "../src/types";

const PROFILE: Profile = {
  ...DEFAULT_PROFILE,
  skills: ["TypeScript", "React", "GraphQL"],
  yearsOfExperience: "5"
};

const RESUMES: StoredResume[] = [
  {
    id: "res-1",
    label: "Full Stack",
    fileName: "fs.pdf",
    base64Data: "AQID",
    extractedText: "TypeScript, React, GraphQL, Node.js",
    isDefault: true,
    uploadedAt: "2026-12-04T00:00:00Z"
  }
];

describe("Wellfound on-page assistant", () => {
  it("drives available filter controls and reports missing ones cleanly", async () => {
    document.documentElement.innerHTML = wellfoundSearchHtml;
    const prefs: SearchPreferences = {
      ...DEFAULT_SEARCH_PREFERENCES,
      roles: ["Frontend Engineer"],
      locations: ["San Francisco"],
      remote: true,
      experienceLevel: "Senior",
      companySize: "51-200" // Not in fixture DOM -> should produce manual warning
    };

    const pacer = new ActionPacer({ minDelayMs: 0, maxDelayMs: 0 });
    const result = await driveWellfoundFilters(
      document,
      prefs,
      pacer,
      "https://wellfound.com/jobs"
    );

    expect(result.applied).toEqual(["Role", "Location", "Remote", "Experience"]);
    expect(result.warnings).toContain(
      "Couldn't set filter Company size, please set it manually"
    );
    expect((document.getElementById("wf_role") as HTMLInputElement).value).toBe(
      "Frontend Engineer"
    );
    expect((document.getElementById("wf_remote") as HTMLInputElement).checked).toBe(true);
    expect((document.getElementById("wf_exp") as HTMLSelectElement).value).toBe("senior");
  });

  it("scores loaded job cards, injects colored badges, and renders side panel on click", () => {
    document.documentElement.innerHTML = wellfoundSearchHtml;
    const prefs: SearchPreferences = {
      ...DEFAULT_SEARCH_PREFERENCES,
      keywordsExclude: ["PHP"]
    };

    const result = scoreWellfoundCardsOnPage(
      document,
      PROFILE,
      prefs,
      RESUMES,
      "https://wellfound.com/jobs"
    );

    expect(result.scoredCount).toBe(2);
    expect(result.cards[0].result.score).toBeGreaterThanOrEqual(70);
    expect(result.cards[1].result.score).toBe(0);
    expect(result.cards[1].result.excludedReason).toContain("PHP");

    const badges = document.querySelectorAll(".applypilot-score-badge");
    expect(badges.length).toBe(2);

    // Simulate user clicking the first job card -> side panel appears
    const firstCard = document.querySelector<HTMLElement>("[data-test='JobSearchResult']");
    firstCard?.click();
    const sidePanel = document.getElementById("applypilot-side-panel");
    expect(sidePanel).not.toBeNull();
    expect(sidePanel?.textContent).toContain("Matched:");
  });

  it("stops immediately when a CAPTCHA or login prompt is detected", () => {
    document.body.innerHTML = `<div>Please verify you are human to continue.</div>`;
    const safety = detectSafetyBlocker(document, "https://wellfound.com/jobs");
    expect(safety.blocked).toBe(true);
    expect(safety.reason).toContain("CAPTCHA");
  });
});
