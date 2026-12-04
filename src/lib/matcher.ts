import type { Profile, SearchPreferences, StoredResume } from "../types";

export type ScoreColor = "green" | "yellow" | "red";

export interface JobKeywordExtract {
  skills: string[];
  requiredYears: number | null;
}

export interface ResumeMatchResult {
  resumeId: string;
  resumeLabel: string;
  score: number;
  color: ScoreColor;
  matched: string[];
  missing: string[];
  requiredYears: number | null;
  excludedReason?: string;
}

export interface JobMatchEvaluation {
  bestResumeId: string | null;
  bestResult: ResumeMatchResult;
  perResume: ResumeMatchResult[];
}

const TECH_KEYWORDS = [
  "TypeScript",
  "JavaScript",
  "React",
  "React.js",
  "Next.js",
  "Vue",
  "Angular",
  "Node.js",
  "Express",
  "Express.js",
  "MERN",
  "NestJS",
  "Python",
  "Django",
  "FastAPI",
  "Flask",
  "Go",
  "Rust",
  "Java",
  "Spring",
  "C++",
  "C#",
  "Shell Scripting",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "GraphQL",
  "REST",
  "REST APIs",
  "gRPC",
  "Docker",
  "Kubernetes",
  "AWS",
  "GCP",
  "Azure",
  "Terraform",
  "CI/CD",
  "GitHub Actions",
  "Git",
  "GitHub",
  "Linux",
  "Postman",
  "Vercel",
  "Tailwind CSS",
  "HTML",
  "HTML5",
  "CSS",
  "CSS3",
  "OpenCV",
  "MediaPipe",
  "Playwright",
  "Vitest",
  "Jest",
  "PyTorch",
  "TensorFlow",
  "TensorFlow.js",
  "Kafka",
  "RabbitMQ"
];

/** Escapes special regex characters in a keyword string. */
function escapeRegex(value: string): string {
  try {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  } catch (error) {
    console.error("Failed to escape regex:", error);
    return value;
  }
}

/** Checks if a keyword or phrase appears in target text as a whole token. */
function containsKeyword(text: string, keyword: string): boolean {
  try {
    const trimmed = keyword.trim();
    if (!trimmed) {
      return false;
    }
    const pattern = new RegExp(
      `(?:^|[^a-z0-9])${escapeRegex(trimmed)}(?:$|[^a-z0-9])`,
      "i"
    );
    return pattern.test(text);
  } catch (error) {
    console.error("Failed to check keyword:", error);
    return false;
  }
}

/** Returns green (70+), yellow (40-69), or red (<40) for a match score. */
export function getScoreColor(score: number): ScoreColor {
  try {
    if (score >= 70) {
      return "green";
    }
    if (score >= 40) {
      return "yellow";
    }
    return "red";
  } catch (error) {
    console.error("Failed to compute score color:", error);
    return "red";
  }
}

/** Extracts tech skills, tools, and years of experience from a job description without an API. */
export function extractJobKeywords(
  description: string,
  includeKeywords: string[] = []
): JobKeywordExtract {
  try {
    const found = new Set<string>();

    for (const kw of TECH_KEYWORDS) {
      if (containsKeyword(description, kw)) {
        found.add(kw);
      }
    }

    for (const inc of includeKeywords) {
      if (inc.trim() && containsKeyword(description, inc)) {
        found.add(inc.trim());
      }
    }

    const yearsMatch = description.match(/(\d+)\s*\+?\s*years?(?:\s+of)?\s+experience/i);
    const requiredYears = yearsMatch ? Number(yearsMatch[1]) : null;

    return {
      skills: Array.from(found),
      requiredYears: Number.isFinite(requiredYears) ? requiredYears : null
    };
  } catch (error) {
    console.error("Failed to extract job keywords:", error);
    return { skills: [], requiredYears: null };
  }
}

/** Parses USD hourly, monthly, or annual salary numbers from a job posting snippet. */
export function extractJobSalaryUsd(
  text: string
): { unit: "hourly" | "monthly"; maxAmount: number } | null {
  try {
    const hourlyMatch = text.match(
      /\$\s*(\d+(?:\.\d+)?)\s*(?:[-–]\s*\$?\s*(\d+(?:\.\d+)?))?\s*(?:\/|\s*per\s*)(?:hr|hour)\b/i
    );
    if (hourlyMatch) {
      const low = Number(hourlyMatch[1]);
      const high = hourlyMatch[2] ? Number(hourlyMatch[2]) : low;
      return { unit: "hourly", maxAmount: Math.max(low, high) };
    }

    const monthlyMatch = text.match(
      /\$\s*([\d,]+)\s*(?:[-–]\s*\$?\s*([\d,]+))?\s*(?:\/|\s*per\s*)(?:mo|month)\b/i
    );
    if (monthlyMatch) {
      const low = Number(monthlyMatch[1].replace(/,/g, ""));
      const high = monthlyMatch[2] ? Number(monthlyMatch[2].replace(/,/g, "")) : low;
      return { unit: "monthly", maxAmount: Math.max(low, high) };
    }

    const annualKMatch = text.match(
      /\$\s*(\d+(?:\.\d+)?)\s*k\s*(?:[-–]\s*\$?\s*(\d+(?:\.\d+)?)\s*k)?/i
    );
    if (annualKMatch) {
      const low = Number(annualKMatch[1]) * 1000;
      const high = annualKMatch[2] ? Number(annualKMatch[2]) * 1000 : low;
      return { unit: "monthly", maxAmount: Math.round(Math.max(low, high) / 12) };
    }

    const annualMatch = text.match(
      /\$\s*([\d,]{4,})\s*(?:[-–]\s*\$?\s*([\d,]{4,}))?\s*(?:\/|\s*per\s*)?(?:yr|year|annually)\b/i
    );
    if (annualMatch) {
      const low = Number(annualMatch[1].replace(/,/g, ""));
      const high = annualMatch[2] ? Number(annualMatch[2].replace(/,/g, "")) : low;
      return { unit: "monthly", maxAmount: Math.round(Math.max(low, high) / 12) };
    }

    return null;
  } catch (error) {
    console.error("Failed to extract salary:", error);
    return null;
  }
}

/** Checks Remote-India, seniority/experience, and minimum salary constraints. */
function checkPreferenceExclusion(
  description: string,
  prefs: SearchPreferences,
  requiredYears: number | null
): string | null {
  try {
    const wantsIndiaRemote =
      prefs.remote && prefs.locations.some((loc) => /\bindia\b/i.test(loc));
    if (wantsIndiaRemote) {
      if (/\b(on-?site|in-?office)\b/i.test(description) && !/\bremote\b/i.test(description)) {
        return "Not Remote (on-site required)";
      }
      if (
        /\b(us only|united states only|u\.s\. only|must reside in the us|uk only|eu only|europe only|canada only|authorized to work in the us)\b/i.test(
          description
        ) &&
        !/\b(india|worldwide|anywhere|global)\b/i.test(description)
      ) {
        return "Location restricted outside India";
      }
    }

    const wantsJuniorOrIntern =
      /\b(intern|internship|entry|junior)\b/i.test(prefs.experienceLevel) &&
      !/\bsenior\b/i.test(prefs.experienceLevel);
    if (
      wantsJuniorOrIntern &&
      /\b(senior|sr\.?|staff|principal|lead|manager|director|vp|architect)\b/i.test(description) &&
      !/\b(intern|internship|entry[- ]level|junior)\b/i.test(description)
    ) {
      return "Senior/Lead role (looking for Intern/Entry/Junior)";
    }

    if (
      prefs.maxYearsExperience !== undefined &&
      requiredYears !== null &&
      requiredYears > prefs.maxYearsExperience
    ) {
      return `Requires ${requiredYears}+ yrs (max ${prefs.maxYearsExperience} yr)`;
    }

    const salary = extractJobSalaryUsd(description);
    if (salary) {
      if (
        salary.unit === "hourly" &&
        prefs.minHourlyUsd !== undefined &&
        salary.maxAmount < prefs.minHourlyUsd
      ) {
        return `Below min rate ($${salary.maxAmount}/hr < $${prefs.minHourlyUsd}/hr)`;
      }
      if (
        salary.unit === "monthly" &&
        prefs.minMonthlySalaryUsd !== undefined &&
        salary.maxAmount < prefs.minMonthlySalaryUsd
      ) {
        return `Below min salary ($${salary.maxAmount}/mo < $${prefs.minMonthlySalaryUsd}/mo)`;
      }
    }

    return null;
  } catch (error) {
    console.error("Failed preference exclusion check:", error);
    return null;
  }
}

/** Scores a single candidate text + Profile skills against a job description and SearchPreferences. */
export function scoreCandidateAgainstJob(
  description: string,
  profile: Profile,
  prefs: SearchPreferences,
  resumeId: string,
  resumeLabel: string,
  resumeText: string
): ResumeMatchResult {
  try {
    // 1. Check excluded keywords first: any match forces score to 0 with reason.
    for (const excluded of prefs.keywordsExclude) {
      if (excluded.trim() && containsKeyword(description, excluded)) {
        return {
          resumeId,
          resumeLabel,
          score: 0,
          color: "red",
          matched: [],
          missing: [],
          requiredYears: null,
          excludedReason: `Excluded keyword matched: ${excluded.trim()}`
        };
      }
    }

    // 2. Extract job keywords & years of experience
    const extracted = extractJobKeywords(description, prefs.keywordsInclude);

    // 3. Check Remote-India, Junior/Intern max years, and min salary constraints
    const exclusion = checkPreferenceExclusion(description, prefs, extracted.requiredYears);
    if (exclusion) {
      return {
        resumeId,
        resumeLabel,
        score: 0,
        color: "red",
        matched: [],
        missing: [],
        requiredYears: extracted.requiredYears,
        excludedReason: exclusion
      };
    }

    const candidateCorpus = [
      profile.skills.join(", "),
      resumeText,
      profile.resumeText
    ]
      .filter(Boolean)
      .join("\n");

    const matched: string[] = [];
    const missing: string[] = [];

    for (const skill of extracted.skills) {
      const inProfileSkills = profile.skills.some(
        (s) => s.trim().toLowerCase() === skill.toLowerCase()
      );
      if (inProfileSkills || containsKeyword(candidateCorpus, skill)) {
        matched.push(skill);
      } else {
        missing.push(skill);
      }
    }

    // Include-keyword bonus: reward preferred keywords present in both job and candidate
    const includeBoostTotal = prefs.keywordsInclude.filter(
      (kw) => kw.trim() && containsKeyword(description, kw)
    );
    const includeBoostMatched = includeBoostTotal.filter((kw) =>
      containsKeyword(candidateCorpus, kw)
    );

    // Years of experience check
    let yearsPenalty = 0;
    const candidateYears = Number(profile.yearsOfExperience);
    if (
      extracted.requiredYears !== null &&
      Number.isFinite(candidateYears) &&
      candidateYears > 0 &&
      candidateYears < extracted.requiredYears
    ) {
      yearsPenalty = Math.min(20, (extracted.requiredYears - candidateYears) * 5);
    }

    let rawScore = 50;
    if (extracted.skills.length > 0) {
      rawScore = Math.round((matched.length / extracted.skills.length) * 100);
    } else {
      // No known tech skills in snippet (e.g. search-card view): compare against target roles.
      const targetRoles =
        prefs.roles.length > 0
          ? prefs.roles
          : profile.experience.map((e) => e.title).filter(Boolean);
      const roleTokens = Array.from(
        new Set(
          targetRoles
            .flatMap((r) => r.toLowerCase().split(/[\s,/()-]+/))
            .filter((t) => t.length >= 2)
        )
      );
      if (roleTokens.length > 0) {
        const matchedRoleTokens = roleTokens.filter((tok) => containsKeyword(description, tok));
        if (matchedRoleTokens.length === 0) {
          rawScore = 15;
          missing.push(...targetRoles.slice(0, 3));
        } else {
          rawScore = Math.min(
            85,
            Math.round(50 + (matchedRoleTokens.length / roleTokens.length) * 40)
          );
          matched.push(...matchedRoleTokens);
        }
      }
    }
    if (includeBoostMatched.length > 0) {
      rawScore = Math.min(100, rawScore + includeBoostMatched.length * 5);
    }
    const finalScore = Math.max(0, Math.min(100, rawScore - yearsPenalty));

    return {
      resumeId,
      resumeLabel,
      score: finalScore,
      color: getScoreColor(finalScore),
      matched,
      missing,
      requiredYears: extracted.requiredYears
    };
  } catch (error) {
    console.error("Failed to score candidate against job:", error);
    return {
      resumeId,
      resumeLabel,
      score: 0,
      color: "red",
      matched: [],
      missing: [],
      requiredYears: null,
      excludedReason: "Scoring error"
    };
  }
}

/** Scores Profile + all stored resumes against a job description and picks the highest-scoring resume. */
export function evaluateJobMatch(
  description: string,
  profile: Profile,
  prefs: SearchPreferences,
  resumes: StoredResume[]
): JobMatchEvaluation {
  try {
    if (resumes.length === 0) {
      const fallback = scoreCandidateAgainstJob(
        description,
        profile,
        prefs,
        "profile-default",
        "Profile Resume",
        profile.resumeText
      );
      return {
        bestResumeId: null,
        bestResult: fallback,
        perResume: [fallback]
      };
    }

    const perResume = resumes.map((res) =>
      scoreCandidateAgainstJob(
        description,
        profile,
        prefs,
        res.id,
        res.label,
        res.extractedText
      )
    );

    const sorted = [...perResume].sort((a, b) => b.score - a.score);
    const bestResult = sorted[0];

    return {
      bestResumeId: bestResult.resumeId,
      bestResult,
      perResume
    };
  } catch (error) {
    console.error("Failed to evaluate job match:", error);
    const empty: ResumeMatchResult = {
      resumeId: "error",
      resumeLabel: "Profile",
      score: 0,
      color: "red",
      matched: [],
      missing: [],
      requiredYears: null
    };
    return {
      bestResumeId: null,
      bestResult: empty,
      perResume: [empty]
    };
  }
}
