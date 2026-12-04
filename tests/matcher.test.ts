import { describe, expect, it } from "vitest";
import {
  evaluateJobMatch,
  extractJobKeywords,
  getScoreColor
} from "../src/lib/matcher";
import { DEFAULT_PROFILE, DEFAULT_SEARCH_PREFERENCES } from "../src/lib/storage";
import type { Profile, SearchPreferences, StoredResume } from "../src/types";

const BASE_PROFILE: Profile = {
  ...DEFAULT_PROFILE,
  skills: ["TypeScript", "React"],
  yearsOfExperience: "4"
};

const RESUMES: StoredResume[] = [
  {
    id: "res-backend",
    label: "Backend",
    fileName: "backend.pdf",
    base64Data: "AQID",
    extractedText: "Python, Django, PostgreSQL, Docker, AWS",
    isDefault: true,
    uploadedAt: "2026-12-04T00:00:00Z"
  },
  {
    id: "res-fullstack",
    label: "Full Stack",
    fileName: "fullstack.pdf",
    base64Data: "BAUG",
    extractedText: "TypeScript, React, Node.js, PostgreSQL, GraphQL",
    isDefault: false,
    uploadedAt: "2026-12-04T00:00:00Z"
  }
];

describe("rule-based matcher and resume picker", () => {
  it("extracts tech keywords and years of experience without API", () => {
    const jd = "Seeking a Senior Engineer with 5+ years of experience in TypeScript, React, GraphQL, and AWS.";
    const extracted = extractJobKeywords(jd);
    expect(extracted.requiredYears).toBe(5);
    expect(extracted.skills).toEqual(
      expect.arrayContaining(["TypeScript", "React", "GraphQL", "AWS"])
    );
  });

  it("color-codes scores green (70+), yellow (40-69), and red (<40)", () => {
    expect(getScoreColor(85)).toBe("green");
    expect(getScoreColor(70)).toBe("green");
    expect(getScoreColor(55)).toBe("yellow");
    expect(getScoreColor(40)).toBe("yellow");
    expect(getScoreColor(39)).toBe("red");
    expect(getScoreColor(0)).toBe("red");
  });

  it("sets score to 0 with reason when an excluded keyword matches", () => {
    const prefs: SearchPreferences = {
      ...DEFAULT_SEARCH_PREFERENCES,
      keywordsExclude: ["PHP", "WordPress"]
    };
    const jd = "Build custom WordPress plugins with PHP and React.";
    const evaluation = evaluateJobMatch(jd, BASE_PROFILE, prefs, RESUMES);
    expect(evaluation.bestResult.score).toBe(0);
    expect(evaluation.bestResult.color).toBe("red");
    expect(evaluation.bestResult.excludedReason).toContain("PHP");
  });

  it("auto-selects the highest-scoring resume and lists matched/missing keywords", () => {
    const prefs: SearchPreferences = {
      ...DEFAULT_SEARCH_PREFERENCES,
      keywordsInclude: ["GraphQL"]
    };
    const jd =
      "We need 3+ years of experience with TypeScript, React, Node.js, PostgreSQL, GraphQL, and Kubernetes.";
    const evaluation = evaluateJobMatch(jd, BASE_PROFILE, prefs, RESUMES);

    expect(evaluation.bestResumeId).toBe("res-fullstack");
    expect(evaluation.bestResult.resumeLabel).toBe("Full Stack");
    expect(evaluation.bestResult.score).toBeGreaterThanOrEqual(70);
    expect(evaluation.bestResult.color).toBe("green");
    expect(evaluation.bestResult.matched).toEqual(
      expect.arrayContaining(["TypeScript", "React", "Node.js", "PostgreSQL", "GraphQL"])
    );
    expect(evaluation.bestResult.missing).toContain("Kubernetes");
  });
});
