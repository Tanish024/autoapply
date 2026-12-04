import type {
  AppSettings,
  DailyAiUsage,
  JobAiCacheEntry,
  Profile,
  ProfileExportBundle,
  SearchPreferences,
  StoredResume,
  TrackedApplication
} from "../types";

export const STORAGE_KEYS = {
  API_KEY: "applypilot_claude_api_key",
  CLAUDE_MODEL: "applypilot_claude_model",
  AI_CACHE: "applypilot_ai_cache",
  AI_USAGE: "applypilot_ai_usage",
  SETTINGS: "applypilot_app_settings",
  PROFILE: "applypilot_user_profile",
  SEARCH_PREFS: "applypilot_search_preferences",
  RESUMES: "applypilot_resumes",
  TRACKER: "applypilot_tracked_applications",
  DAILY_CAP: "applypilot_daily_application_cap"
} as const;

export const DEFAULT_CLAUDE_MODEL = "claude-3-5-sonnet-latest";
export const DEFAULT_DAILY_CAP = 20;
export const DEFAULT_DAILY_AI_LIMIT = 50;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  enabledSites: {
    wellfound: true,
    greenhouse: true,
    lever: true,
    ashby: true
  },
  reviewBeforeFill: false,
  theme: "light",
  dailyAiLimit: DEFAULT_DAILY_AI_LIMIT
};

export const DEFAULT_PROFILE: Profile = {
  fullName: "",
  email: "",
  phone: "",
  location: "",
  links: {
    portfolioUrl: "",
    githubUrl: "",
    otherUrls: []
  },
  education: [],
  experience: [],
  projects: [],
  skills: [],
  workAuthorization: "Authorized to work",
  noticePeriod: "",
  expectedSalary: "",
  yearsOfExperience: "",
  eeo: {
    gender: "Decline to answer",
    ethnicity: "Decline to answer",
    veteranStatus: "Decline to answer",
    disabilityStatus: "Decline to answer"
  },
  resumeText: ""
};

export const DEFAULT_SEARCH_PREFERENCES: SearchPreferences = {
  roles: [],
  locations: [],
  remote: false,
  experienceLevel: "",
  maxYearsExperience: undefined,
  minMonthlySalaryUsd: undefined,
  minHourlyUsd: undefined,
  companySize: "",
  keywordsInclude: [],
  keywordsExclude: []
};

/** Reads the user's Claude API key from chrome.storage.local. */
export async function getApiKey(): Promise<string> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.API_KEY);
    return typeof result[STORAGE_KEYS.API_KEY] === "string" ? result[STORAGE_KEYS.API_KEY] : "";
  } catch (error) {
    console.error("Failed to read API key:", error);
    return "";
  }
}

/** Saves the user's Claude API key to chrome.storage.local. */
export async function saveApiKey(apiKey: string): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.API_KEY]: apiKey.trim() });
  } catch (error) {
    console.error("Failed to save API key:", error);
    throw error;
  }
}

/** Reads the candidate Profile from chrome.storage.local with safe defaults. */
export async function getProfile(): Promise<Profile> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.PROFILE);
    const stored = result[STORAGE_KEYS.PROFILE] as Partial<Profile> | undefined;
    return {
      ...DEFAULT_PROFILE,
      ...(stored ?? {}),
      links: { ...DEFAULT_PROFILE.links, ...(stored?.links ?? {}) },
      eeo: { ...DEFAULT_PROFILE.eeo, ...(stored?.eeo ?? {}) },
      education: Array.isArray(stored?.education) ? stored.education : [],
      experience: Array.isArray(stored?.experience) ? stored.experience : [],
      projects: Array.isArray(stored?.projects) ? stored.projects : [],
      skills: Array.isArray(stored?.skills) ? stored.skills : []
    };
  } catch (error) {
    console.error("Failed to read profile:", error);
    return { ...DEFAULT_PROFILE };
  }
}

/** Saves the candidate Profile to chrome.storage.local. */
export async function saveProfile(profile: Profile): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.PROFILE]: profile });
  } catch (error) {
    console.error("Failed to save profile:", error);
    throw error;
  }
}

/** Reads SearchPreferences from chrome.storage.local. */
export async function getSearchPreferences(): Promise<SearchPreferences> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.SEARCH_PREFS);
    const stored = result[STORAGE_KEYS.SEARCH_PREFS] as Partial<SearchPreferences> | undefined;
    return {
      ...DEFAULT_SEARCH_PREFERENCES,
      ...(stored ?? {}),
      roles: Array.isArray(stored?.roles) ? stored.roles : [],
      locations: Array.isArray(stored?.locations) ? stored.locations : [],
      keywordsInclude: Array.isArray(stored?.keywordsInclude) ? stored.keywordsInclude : [],
      keywordsExclude: Array.isArray(stored?.keywordsExclude) ? stored.keywordsExclude : []
    };
  } catch (error) {
    console.error("Failed to read search preferences:", error);
    return { ...DEFAULT_SEARCH_PREFERENCES };
  }
}

/** Saves SearchPreferences to chrome.storage.local. */
export async function saveSearchPreferences(prefs: SearchPreferences): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.SEARCH_PREFS]: prefs });
  } catch (error) {
    console.error("Failed to save search preferences:", error);
    throw error;
  }
}

/** Reads all stored PDF resumes from chrome.storage.local. */
export async function getResumes(): Promise<StoredResume[]> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.RESUMES);
    const list = result[STORAGE_KEYS.RESUMES];
    return Array.isArray(list) ? (list as StoredResume[]) : [];
  } catch (error) {
    console.error("Failed to read resumes:", error);
    return [];
  }
}

/** Saves a new or updated resume to chrome.storage.local, enforcing a single default. */
export async function saveResume(resume: StoredResume): Promise<StoredResume[]> {
  try {
    const existing = await getResumes();
    const shouldBeDefault = resume.isDefault || existing.length === 0;
    const normalized = existing.map((item) =>
      shouldBeDefault ? { ...item, isDefault: false } : item
    );
    const idx = normalized.findIndex((item) => item.id === resume.id);
    const entry: StoredResume = { ...resume, isDefault: shouldBeDefault };
    if (idx >= 0) {
      normalized[idx] = entry;
    } else {
      normalized.push(entry);
    }
    await chrome.storage.local.set({ [STORAGE_KEYS.RESUMES]: normalized });
    return normalized;
  } catch (error) {
    console.error("Failed to save resume:", error);
    throw error;
  }
}

/** Sets a specific resume ID as the default resume. */
export async function setDefaultResume(id: string): Promise<StoredResume[]> {
  try {
    const existing = await getResumes();
    const updated = existing.map((item) => ({
      ...item,
      isDefault: item.id === id
    }));
    await chrome.storage.local.set({ [STORAGE_KEYS.RESUMES]: updated });
    return updated;
  } catch (error) {
    console.error("Failed to set default resume:", error);
    throw error;
  }
}

/** Deletes a stored resume by ID and reassigns default if needed. */
export async function deleteResume(id: string): Promise<StoredResume[]> {
  try {
    const existing = await getResumes();
    const remaining = existing.filter((item) => item.id !== id);
    if (remaining.length > 0 && !remaining.some((item) => item.isDefault)) {
      remaining[0] = { ...remaining[0], isDefault: true };
    }
    await chrome.storage.local.set({ [STORAGE_KEYS.RESUMES]: remaining });
    return remaining;
  } catch (error) {
    console.error("Failed to delete resume:", error);
    throw error;
  }
}

/** Returns the default resume's extracted text, falling back to profile.resumeText. */
export async function getActiveResumeText(): Promise<string> {
  try {
    const [resumes, profile] = await Promise.all([getResumes(), getProfile()]);
    const defaultResume = resumes.find((r) => r.isDefault) ?? resumes[0];
    return defaultResume?.extractedText?.trim() || profile.resumeText.trim();
  } catch (error) {
    console.error("Failed to get active resume text:", error);
    return "";
  }
}

/** Exports Profile and SearchPreferences as a serialized JSON string. */
export function exportProfileBundle(profile: Profile, searchPreferences: SearchPreferences): string {
  try {
    const bundle: ProfileExportBundle = {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile,
      searchPreferences
    };
    return JSON.stringify(bundle, null, 2);
  } catch (error) {
    console.error("Failed to export profile bundle:", error);
    throw error;
  }
}

/** Parses and validates a JSON profile export bundle. */
export function importProfileBundle(jsonText: string): {
  profile: Profile;
  searchPreferences: SearchPreferences;
} {
  try {
    const parsed = JSON.parse(jsonText) as Partial<ProfileExportBundle>;
    if (!parsed.profile || typeof parsed.profile !== "object") {
      throw new Error("Invalid JSON: missing 'profile' object.");
    }
    const profile: Profile = {
      ...DEFAULT_PROFILE,
      ...parsed.profile,
      links: { ...DEFAULT_PROFILE.links, ...(parsed.profile.links ?? {}) },
      eeo: { ...DEFAULT_PROFILE.eeo, ...(parsed.profile.eeo ?? {}) }
    };
    const searchPreferences: SearchPreferences = {
      ...DEFAULT_SEARCH_PREFERENCES,
      ...(parsed.searchPreferences ?? {})
    };
    return { profile, searchPreferences };
  } catch (error) {
    console.error("Failed to import profile bundle:", error);
    throw error;
  }
}

/** Reads all tracked job applications from chrome.storage.local. */
export async function getTrackedApplications(): Promise<TrackedApplication[]> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.TRACKER);
    const list = result[STORAGE_KEYS.TRACKER];
    return Array.isArray(list) ? (list as TrackedApplication[]) : [];
  } catch (error) {
    console.error("Failed to read tracked applications:", error);
    return [];
  }
}

/** Saves or updates a tracked job application in chrome.storage.local. */
export async function upsertTrackedApplication(app: TrackedApplication): Promise<TrackedApplication[]> {
  try {
    const existing = await getTrackedApplications();
    const normAppUrl = app.url.trim() ? normalizeJobCacheKey(app.url) : "";
    const index = existing.findIndex(
      (item) =>
        item.id === app.id ||
        (Boolean(normAppUrl) && normalizeJobCacheKey(item.url) === normAppUrl)
    );
    const updated = [...existing];
    if (index >= 0) {
      updated[index] = { ...existing[index], ...app };
    } else {
      updated.unshift(app);
    }
    await chrome.storage.local.set({ [STORAGE_KEYS.TRACKER]: updated });
    return updated;
  } catch (error) {
    console.error("Failed to upsert tracked application:", error);
    throw error;
  }
}

/** Removes a tracked job application by ID from chrome.storage.local. */
export async function deleteTrackedApplication(id: string): Promise<TrackedApplication[]> {
  try {
    const existing = await getTrackedApplications();
    const updated = existing.filter((item) => item.id !== id);
    await chrome.storage.local.set({ [STORAGE_KEYS.TRACKER]: updated });
    return updated;
  } catch (error) {
    console.error("Failed to delete tracked application:", error);
    throw error;
  }
}

/** Finds an existing tracked application matching the same URL or company+role. */
export function findDuplicateApplication(
  existing: TrackedApplication[],
  candidate: { company: string; title: string; url: string }
): TrackedApplication | null {
  try {
    const normUrl = normalizeJobCacheKey(candidate.url);
    const normCompany = candidate.company.trim().toLowerCase();
    const normTitle = candidate.title.trim().toLowerCase();

    return (
      existing.find((item) => {
        if (normUrl && normalizeJobCacheKey(item.url) === normUrl) {
          return true;
        }
        return (
          normCompany.length > 0 &&
          normTitle.length > 0 &&
          item.company.trim().toLowerCase() === normCompany &&
          item.title.trim().toLowerCase() === normTitle
        );
      }) ?? null
    );
  } catch (error) {
    console.error("Failed to check duplicate application:", error);
    return null;
  }
}

/** Escapes a single CSV cell according to RFC 4180. */
function escapeCsvCell(value: string): string {
  try {
    if (/[",\r\n]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  } catch (error) {
    console.error("Failed to escape CSV cell:", error);
    return value;
  }
}

/** Exports tracked applications as a CSV string. */
export function exportApplicationsToCsv(applications: TrackedApplication[]): string {
  try {
    const headers = [
      "Company",
      "Role",
      "URL",
      "Site",
      "Date",
      "Resume Used",
      "Match Score",
      "Status"
    ];
    const rows = applications.map((app) => [
      escapeCsvCell(app.company),
      escapeCsvCell(app.title),
      escapeCsvCell(app.url),
      escapeCsvCell(app.platform),
      escapeCsvCell(app.savedAt),
      escapeCsvCell(app.resumeUsed ?? ""),
      escapeCsvCell(app.score !== undefined ? String(app.score) : ""),
      escapeCsvCell(app.status)
    ]);
    return [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  } catch (error) {
    console.error("Failed to export applications to CSV:", error);
    throw error;
  }
}

/** Reads the daily logged application cap (defaults to 20). */
export async function getDailyApplicationCap(): Promise<number> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.DAILY_CAP);
    const val = Number(result[STORAGE_KEYS.DAILY_CAP]);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : DEFAULT_DAILY_CAP;
  } catch (error) {
    console.error("Failed to read daily cap:", error);
    return DEFAULT_DAILY_CAP;
  }
}

/** Saves the daily logged application cap to chrome.storage.local. */
export async function saveDailyApplicationCap(cap: number): Promise<void> {
  try {
    const safeCap = Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : DEFAULT_DAILY_CAP;
    await chrome.storage.local.set({ [STORAGE_KEYS.DAILY_CAP]: safeCap });
  } catch (error) {
    console.error("Failed to save daily cap:", error);
    throw error;
  }
}

/** Counts how many applications were logged today (local calendar date). */
export async function getTodayLoggedCount(): Promise<number> {
  try {
    const apps = await getTrackedApplications();
    const todayPrefix = new Date().toISOString().slice(0, 10);
    return apps.filter((app) => app.savedAt.startsWith(todayPrefix)).length;
  } catch (error) {
    console.error("Failed to count today's logged applications:", error);
    return 0;
  }
}

/** Reads the configured Claude model name (with sensible default). */
export async function getClaudeModel(): Promise<string> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.CLAUDE_MODEL);
    const val = result[STORAGE_KEYS.CLAUDE_MODEL];
    return typeof val === "string" && val.trim() ? val.trim() : DEFAULT_CLAUDE_MODEL;
  } catch (error) {
    console.error("Failed to read Claude model:", error);
    return DEFAULT_CLAUDE_MODEL;
  }
}

/** Saves the configured Claude model name to chrome.storage.local. */
export async function saveClaudeModel(model: string): Promise<void> {
  try {
    const clean = model.trim() || DEFAULT_CLAUDE_MODEL;
    await chrome.storage.local.set({ [STORAGE_KEYS.CLAUDE_MODEL]: clean });
  } catch (error) {
    console.error("Failed to save Claude model:", error);
    throw error;
  }
}

/** Normalizes a job URL for consistent per-job AI caching. */
function normalizeJobCacheKey(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

/** Reads cached AI results for a specific job URL from chrome.storage.local. */
export async function getJobAiCache(jobUrl: string): Promise<JobAiCacheEntry | null> {
  try {
    const key = normalizeJobCacheKey(jobUrl);
    const result = await chrome.storage.local.get(STORAGE_KEYS.AI_CACHE);
    const map = (result[STORAGE_KEYS.AI_CACHE] as Record<string, JobAiCacheEntry> | undefined) ?? {};
    return map[key] ?? null;
  } catch (error) {
    console.error("Failed to read job AI cache:", error);
    return null;
  }
}

/** Saves or merges AI results for a specific job URL into chrome.storage.local. */
export async function saveJobAiCache(
  jobUrl: string,
  patch: Partial<JobAiCacheEntry>
): Promise<JobAiCacheEntry> {
  try {
    const key = normalizeJobCacheKey(jobUrl);
    const result = await chrome.storage.local.get(STORAGE_KEYS.AI_CACHE);
    const map = (result[STORAGE_KEYS.AI_CACHE] as Record<string, JobAiCacheEntry> | undefined) ?? {};
    const existing = map[key] ?? { updatedAt: new Date().toISOString() };
    const updated: JobAiCacheEntry = {
      ...existing,
      ...patch,
      questionAnswers: {
        ...(existing.questionAnswers ?? {}),
        ...(patch.questionAnswers ?? {})
      },
      updatedAt: new Date().toISOString()
    };
    map[key] = updated;
    await chrome.storage.local.set({ [STORAGE_KEYS.AI_CACHE]: map });
    return updated;
  } catch (error) {
    console.error("Failed to save job AI cache:", error);
    throw error;
  }
}

/** Reads AppSettings (per-site toggles, reviewBeforeFill, theme, dailyAiLimit). */
export async function getAppSettings(): Promise<AppSettings> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
    const stored = result[STORAGE_KEYS.SETTINGS] as Partial<AppSettings> | undefined;
    return {
      ...DEFAULT_APP_SETTINGS,
      ...(stored ?? {}),
      enabledSites: {
        ...DEFAULT_APP_SETTINGS.enabledSites,
        ...(stored?.enabledSites ?? {})
      }
    };
  } catch (error) {
    console.error("Failed to read app settings:", error);
    return { ...DEFAULT_APP_SETTINGS };
  }
}

/** Saves AppSettings to chrome.storage.local. */
export async function saveAppSettings(settings: AppSettings): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
  } catch (error) {
    console.error("Failed to save app settings:", error);
    throw error;
  }
}

/** Reads today's AI API call count from chrome.storage.local. */
export async function getDailyAiUsage(): Promise<DailyAiUsage> {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.AI_USAGE);
    const stored = result[STORAGE_KEYS.AI_USAGE] as Partial<DailyAiUsage> | undefined;
    if (stored?.date === today && typeof stored.count === "number") {
      return { date: today, count: stored.count };
    }
    return { date: today, count: 0 };
  } catch (error) {
    console.error("Failed to read daily AI usage:", error);
    return { date: today, count: 0 };
  }
}

/** Increments today's AI API call count in chrome.storage.local. */
export async function incrementDailyAiUsage(): Promise<DailyAiUsage> {
  try {
    const current = await getDailyAiUsage();
    const next: DailyAiUsage = { date: current.date, count: current.count + 1 };
    await chrome.storage.local.set({ [STORAGE_KEYS.AI_USAGE]: next });
    return next;
  } catch (error) {
    console.error("Failed to increment daily AI usage:", error);
    return { date: new Date().toISOString().slice(0, 10), count: 0 };
  }
}

/** Clears all ApplyPilot data from chrome.storage.local. */
export async function clearAllData(): Promise<void> {
  try {
    await chrome.storage.local.clear();
  } catch (error) {
    console.error("Failed to clear all local data:", error);
    throw error;
  }
}
