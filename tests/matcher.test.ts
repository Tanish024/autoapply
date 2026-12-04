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

  it("scores non-matching role titles below 40% even without tech keywords in snippet", () => {
    const prefs: SearchPreferences = {
      ...DEFAULT_SEARCH_PREFERENCES,
      roles: ["Full Stack Engineer", "Frontend Engineer"]
    };
    const salesCard = "Checkr — Public Sector Account Executive — Sales";
    const salesEval = evaluateJobMatch(salesCard, BASE_PROFILE, prefs, RESUMES);
    expect(salesEval.bestResult.score).toBeLessThan(40);
    expect(salesEval.bestResult.color).toBe("red");

    const engCard = "Acme — Senior Full Stack Engineer";
    const engEval = evaluateJobMatch(engCard, BASE_PROFILE, prefs, RESUMES);
    expect(engEval.bestResult.score).toBeGreaterThanOrEqual(70);
    expect(engEval.bestResult.color).toBe("green");
  });

  it("enforces Remote-India, Intern/Junior (<=1 yr), and $1000/mo or $50/hr min salary", () => {
    const strictPrefs: SearchPreferences = {
      ...DEFAULT_SEARCH_PREFERENCES,
      roles: ["Full Stack Developer", "Software Engineer Intern"],
      locations: ["India", "Remote"],
      remote: true,
      experienceLevel: "Internship, Entry Level, Junior",
      maxYearsExperience: 1,
      minMonthlySalaryUsd: 1000,
      minHourlyUsd: 50
    };

    const seniorJd = "Senior Full Stack Developer — Remote India — TypeScript, React, $2000/mo";
    expect(evaluateJobMatch(seniorJd, BASE_PROFILE, strictPrefs, RESUMES).bestResult.score).toBe(0);

    const tooManyYearsJd =
      "Junior Full Stack Developer — Remote India — 3+ years of experience with React, TypeScript";
    expect(
      evaluateJobMatch(tooManyYearsJd, BASE_PROFILE, strictPrefs, RESUMES).bestResult.score
    ).toBe(0);

    const usOnlyJd = "Junior Full Stack Developer — US Only — React, TypeScript, $1500/mo";
    expect(evaluateJobMatch(usOnlyJd, BASE_PROFILE, strictPrefs, RESUMES).bestResult.score).toBe(0);

    const lowMonthlyJd =
      "Software Engineer Intern — Remote India — React, TypeScript, $700/month";
    expect(
      evaluateJobMatch(lowMonthlyJd, BASE_PROFILE, strictPrefs, RESUMES).bestResult.score
    ).toBe(0);

    const lowHourlyJd = "Junior Full Stack Developer — Remote India — React, TypeScript, $35/hr";
    expect(evaluateJobMatch(lowHourlyJd, BASE_PROFILE, strictPrefs, RESUMES).bestResult.score).toBe(
      0
    );

    const goodMatchJd =
      "Full Stack Developer Intern (1 year experience) — Remote (India) — React, TypeScript, Node.js, $1,500/mo";
    const goodEval = evaluateJobMatch(goodMatchJd, BASE_PROFILE, strictPrefs, RESUMES);
    expect(goodEval.bestResult.score).toBeGreaterThanOrEqual(70);
    expect(goodEval.bestResult.color).toBe("green");
  });
});
