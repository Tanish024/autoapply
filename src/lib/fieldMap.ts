import type { Profile } from "../types";

export interface FieldMappingRule {
  id: string;
  label: string;
  patterns: RegExp[];
  getValue: (profile: Profile) => string;
}

/** Splits a full name into first and last name parts. */
export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  try {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return { firstName: "", lastName: "" };
    }
    if (parts.length === 1) {
      return { firstName: parts[0], lastName: "" };
    }
    return {
      firstName: parts[0],
      lastName: parts.slice(1).join(" ")
    };
  } catch (error) {
    console.error("Failed to split full name:", error);
    return { firstName: "", lastName: "" };
  }
}

export const FIELD_MAP_RULES: FieldMappingRule[] = [
  {
    id: "firstName",
    label: "First Name",
    patterns: [/first[\s_-]*name/i, /given[\s_-]*name/i, /\bfname\b/i],
    getValue: (p) => splitFullName(p.fullName).firstName
  },
  {
    id: "lastName",
    label: "Last Name",
    patterns: [/last[\s_-]*name/i, /family[\s_-]*name/i, /surname/i, /\blname\b/i],
    getValue: (p) => splitFullName(p.fullName).lastName
  },
  {
    id: "fullName",
    label: "Full Name",
    patterns: [/full[\s_-]*name/i, /\bname\b/i, /applicant[\s_-]*name/i, /your[\s_-]*name/i],
    getValue: (p) => p.fullName
  },
  {
    id: "email",
    label: "Email",
    patterns: [/e-?mail/i],
    getValue: (p) => p.email
  },
  {
    id: "phone",
    label: "Phone",
    patterns: [/phone/i, /mobile/i, /telephone/i, /\btel\b/i],
    getValue: (p) => p.phone
  },
  {
    id: "location",
    label: "Location",
    patterns: [/location/i, /city/i, /address/i, /where are you based/i],
    getValue: (p) => p.location
  },
  {
    id: "github",
    label: "GitHub",
    patterns: [/github/i],
    getValue: (p) => p.links.githubUrl
  },
  {
    id: "linkedin",
    label: "LinkedIn URL",
    patterns: [/linkedin/i],
    getValue: (p) =>
      p.links.otherUrls.find((u) => u.toLowerCase().includes("linkedin")) ?? ""
  },
  {
    id: "portfolio",
    label: "Portfolio / Website",
    patterns: [/portfolio/i, /website/i, /personal[\s_-]*url/i, /personal[\s_-]*site/i],
    getValue: (p) => p.links.portfolioUrl
  },
  {
    id: "workAuthorization",
    label: "Authorized to Work",
    patterns: [/authorized?[\s_-]*to[\s_-]*work/i, /work[\s_-]*authoriz/i, /legally[\s_-]*authorized/i, /eligible[\s_-]*to[\s_-]*work/i],
    getValue: (p) => p.workAuthorization
  },
  {
    id: "sponsorship",
    label: "Sponsorship",
    patterns: [/sponsor/i, /visa/i],
    getValue: (p) =>
      p.workAuthorization.toLowerCase().includes("sponsor")
        ? p.workAuthorization
        : "No"
  },
  {
    id: "noticePeriod",
    label: "Notice Period",
    patterns: [/notice[\s_-]*period/i, /how soon can you start/i, /availability/i],
    getValue: (p) => p.noticePeriod
  },
  {
    id: "expectedSalary",
    label: "Expected Salary",
    patterns: [/salary/i, /compensation/i, /pay[\s_-]*expectation/i],
    getValue: (p) => p.expectedSalary
  },
  {
    id: "yearsOfExperience",
    label: "Years of Experience",
    patterns: [/years?[\s_-]*(of)?[\s_-]*experience/i, /experience[\s_-]*years/i],
    getValue: (p) => p.yearsOfExperience
  },
  {
    id: "howDidYouHear",
    label: "How Did You Hear",
    patterns: [/how did you hear/i, /referral[\s_-]*source/i, /where did you find/i],
    getValue: () => "Job Board"
  },
  {
    id: "eeoGender",
    label: "EEO Gender",
    patterns: [/gender/i],
    getValue: (p) => p.eeo.gender
  },
  {
    id: "eeoEthnicity",
    label: "EEO Ethnicity",
    patterns: [/race/i, /ethnicity/i],
    getValue: (p) => p.eeo.ethnicity
  },
  {
    id: "eeoVeteran",
    label: "EEO Veteran",
    patterns: [/veteran/i],
    getValue: (p) => p.eeo.veteranStatus
  },
  {
    id: "eeoDisability",
    label: "EEO Disability",
    patterns: [/disability/i, /disabled/i],
    getValue: (p) => p.eeo.disabilityStatus
  }
];

/** Finds the first matching Profile value for a detected form field descriptor. */
export function matchProfileField(
  descriptor: string,
  profile: Profile
): { label: string; value: string } | null {
  try {
    if (!descriptor.trim()) {
      return null;
    }
    for (const rule of FIELD_MAP_RULES) {
      if (rule.patterns.some((pattern) => pattern.test(descriptor))) {
        const value = rule.getValue(profile).trim();
        if (value) {
          return { label: rule.label, value };
        }
      }
    }
    return null;
  } catch (error) {
    console.error("Failed to match profile field:", error);
    return null;
  }
}
