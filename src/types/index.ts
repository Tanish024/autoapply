/** Supported job platforms (explicitly excludes LinkedIn). */
export type SupportedPlatform = "wellfound" | "greenhouse" | "lever" | "ashby" | "unsupported";

/** User profile and resume data stored locally in chrome.storage.local. */
export interface UserProfile {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  portfolioUrl: string;
  githubUrl: string;
  workAuthorization: string;
  resumeText: string;
}

/** Wellfound search filter preferences configured by the user. */
export interface SearchFilters {
  role: string;
  location: string;
  remoteOnly: boolean;
  minSalary: string;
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
export type ApplicationStatus = "Saved" | "Filled" | "Applied" | "Interview" | "Rejected";

/** A tracked job application stored in chrome.storage.local. */
export interface TrackedApplication {
  id: string;
  title: string;
  company: string;
  url: string;
  platform: SupportedPlatform;
  score?: number;
  status: ApplicationStatus;
  savedAt: string;
  notes?: string;
}

/** Result returned by an autofill operation. */
export interface AutofillResult {
  filledCount: number;
  filledFields: string[];
  skippedFields: string[];
  platform: SupportedPlatform;
}

/** Messages exchanged between popup, background service worker, and content scripts. */
export type ExtensionMessage =
  | { type: "GET_PAGE_INFO" }
  | { type: "APPLY_WELLFOUND_FILTERS"; filters: SearchFilters }
  | { type: "EXTRACT_JOBS" }
  | { type: "RENDER_JOB_SCORES"; scores: JobScore[] }
  | { type: "AUTOFILL_FORM"; profile: UserProfile }
  | { type: "SCORE_JOBS"; jobs: JobPosting[] };

/** Standard response envelope for extension messages. */
export interface MessageResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}
