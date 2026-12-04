/** Supported job platforms (explicitly excludes LinkedIn). */
export type SupportedPlatform = "wellfound" | "greenhouse" | "lever" | "ashby" | "unsupported";

/** Education history entry in the user's Profile. */
export interface EducationEntry {
  id: string;
  school: string;
  degree: string;
  field: string;
  startYear: string;
  endYear: string;
}

/** Work experience entry in the user's Profile. */
export interface ExperienceEntry {
  id: string;
  company: string;
  title: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
}

/** Project entry in the user's Profile. */
export interface ProjectEntry {
  id: string;
  name: string;
  url: string;
  description: string;
  technologies: string[];
}

/** Optional Equal Employment Opportunity responses defaulting to "Decline to answer". */
export interface EeoAnswers {
  gender: string;
  ethnicity: string;
  veteranStatus: string;
  disabilityStatus: string;
}

/** Complete candidate Profile stored in chrome.storage.local. */
export interface Profile {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  links: {
    portfolioUrl: string;
    githubUrl: string;
    otherUrls: string[];
  };
  education: EducationEntry[];
  experience: ExperienceEntry[];
  projects: ProjectEntry[];
  skills: string[];
  workAuthorization: string;
  noticePeriod: string;
  expectedSalary: string;
  yearsOfExperience: string;
  eeo: EeoAnswers;
  resumeText: string;
}

/** Job search preferences used for Wellfound filtering and scoring. */
export interface SearchPreferences {
  roles: string[];
  locations: string[];
  remote: boolean;
  experienceLevel: string;
  maxYearsExperience?: number;
  minMonthlySalaryUsd?: number;
  minHourlyUsd?: number;
  companySize: string;
  keywordsInclude: string[];
  keywordsExclude: string[];
}

/** Stored PDF resume stored as base64 with a label and default flag. */
export interface StoredResume {
  id: string;
  label: string;
  fileName: string;
  base64Data: string;
  extractedText: string;
  isDefault: boolean;
  uploadedAt: string;
}

/** JSON export/import bundle for Profile and SearchPreferences. */
export interface ProfileExportBundle {
  version: 1;
  exportedAt: string;
  profile: Profile;
  searchPreferences: SearchPreferences;
}

/** Extracted job posting metadata from the currently open tab. */
export interface JobPosting {
  id: string;
  title: string;
  company: string;
  location: string;
  salary?: string;
  description: string;
  url: string;
  platform: SupportedPlatform;
}

/** AI match score and rationale for a job posting. */
export interface JobScore {
  jobId: string;
  score: number;
  summary: string;
  matchedSkills: string[];
  missingSkills: string[];
}

/** Application status values in the local tracker. */
export type ApplicationStatus = "Saved" | "Applied" | "Interview" | "Rejected" | "Offer";

/** A tracked job application stored in chrome.storage.local. */
export interface TrackedApplication {
  id: string;
  title: string;
  company: string;
  url: string;
  platform: SupportedPlatform;
  resumeUsed?: string;
  score?: number;
  status: ApplicationStatus;
  savedAt: string;
  notes?: string;
}

/** Per-site enable/disable toggles and safety/UI preferences. */
export interface AppSettings {
  enabledSites: {
    wellfound: boolean;
    greenhouse: boolean;
    lever: boolean;
    ashby: boolean;
  };
  reviewBeforeFill: boolean;
  theme: "light" | "dark";
  dailyAiLimit: number;
}

/** Daily AI API call counter stored in chrome.storage.local. */
export interface DailyAiUsage {
  date: string;
  count: number;
}

/** Preview item for "Review before fill" mode. */
export interface AutofillPreviewItem {
  label: string;
  value: string;
}

/** Result returned by an autofill operation. */
export interface AutofillResult {
  filledCount: number;
  filledFields: string[];
  skippedFields: string[];
  platform: SupportedPlatform;
  previewItems?: AutofillPreviewItem[];
}

/** Cached AI generations for a specific job URL. */
export interface JobAiCacheEntry {
  coverLetter?: string;
  questionAnswers?: Record<string, string>;
  updatedAt: string;
}

/** Messages exchanged between popup, background service worker, and content scripts. */
export type ExtensionMessage =
  | { type: "GET_PAGE_INFO" }
  | { type: "APPLY_WELLFOUND_FILTERS"; filters: SearchPreferences }
  | { type: "SCORE_WELLFOUND_PAGE"; profile: Profile; prefs: SearchPreferences; resumes: StoredResume[]; watchScroll: boolean }
  | { type: "STOP_WELLFOUND_SCORING" }
  | { type: "EXTRACT_JOBS" }
  | { type: "RENDER_JOB_SCORES"; scores: JobScore[] }
  | { type: "AUTOFILL_FORM"; profile: Profile; resume?: StoredResume | null; previewOnly?: boolean }
  | { type: "SCORE_JOBS"; jobs: JobPosting[] }
  | {
      type: "GENERATE_COVER_LETTER";
      jobUrl: string;
      jobTitle: string;
      company: string;
      jobDescription: string;
      resumeId?: string;
    }
  | {
      type: "ANSWER_CUSTOM_QUESTION";
      jobUrl: string;
      jobTitle: string;
      company: string;
      jobDescription: string;
      question: string;
    }
  | {
      type: "CHECK_DUPLICATE_APPLICATION";
      company: string;
      title: string;
      url: string;
    }
  | {
      type: "LOG_CONFIRMED_APPLICATION";
      application: TrackedApplication;
    };

/** Standard response envelope for extension messages. */
export interface MessageResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}
