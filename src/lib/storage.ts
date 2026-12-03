import type { SearchFilters, TrackedApplication, UserProfile } from "../types";

const STORAGE_KEYS = {
  API_KEY: "applypilot_claude_api_key",
  PROFILE: "applypilot_user_profile",
  FILTERS: "applypilot_search_filters",
  TRACKER: "applypilot_tracked_applications"
} as const;

export const DEFAULT_PROFILE: UserProfile = {
  fullName: "",
  email: "",
  phone: "",
  location: "",
  portfolioUrl: "",
  githubUrl: "",
  workAuthorization: "Authorized to work",
  resumeText: ""
};

export const DEFAULT_FILTERS: SearchFilters = {
  role: "",
  location: "",
  remoteOnly: false,
  minSalary: ""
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

/** Reads the user profile and resume text from chrome.storage.local. */
export async function getUserProfile(): Promise<UserProfile> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.PROFILE);
    const stored = result[STORAGE_KEYS.PROFILE] as Partial<UserProfile> | undefined;
    return { ...DEFAULT_PROFILE, ...(stored ?? {}) };
  } catch (error) {
    console.error("Failed to read user profile:", error);
    return { ...DEFAULT_PROFILE };
  }
}

/** Saves the user profile and resume text to chrome.storage.local. */
export async function saveUserProfile(profile: UserProfile): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.PROFILE]: profile });
  } catch (error) {
    console.error("Failed to save user profile:", error);
    throw error;
  }
}

/** Reads Wellfound search filter preferences from chrome.storage.local. */
export async function getSearchFilters(): Promise<SearchFilters> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.FILTERS);
    const stored = result[STORAGE_KEYS.FILTERS] as Partial<SearchFilters> | undefined;
    return { ...DEFAULT_FILTERS, ...(stored ?? {}) };
  } catch (error) {
    console.error("Failed to read search filters:", error);
    return { ...DEFAULT_FILTERS };
  }
}

/** Saves Wellfound search filter preferences to chrome.storage.local. */
export async function saveSearchFilters(filters: SearchFilters): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.FILTERS]: filters });
  } catch (error) {
    console.error("Failed to save search filters:", error);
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
    const index = existing.findIndex((item) => item.id === app.id || item.url === app.url);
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
