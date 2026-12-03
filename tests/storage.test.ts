import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PROFILE,
  DEFAULT_SEARCH_PREFERENCES,
  deleteResume,
  exportProfileBundle,
  getActiveResumeText,
  getProfile,
  getResumes,
  getSearchPreferences,
  importProfileBundle,
  saveProfile,
  saveResume,
  saveSearchPreferences,
  setDefaultResume
} from "../src/lib/storage";
import type { StoredResume } from "../src/types";

/** Creates an in-memory mock of chrome.storage.local for unit testing. */
function setupChromeStorageMock(): void {
  const store: Record<string, unknown> = {};
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      local: {
        get: async (keys: string | string[]) => {
          if (typeof keys === "string") {
            return { [keys]: store[keys] };
          }
          const result: Record<string, unknown> = {};
          for (const k of keys) {
            result[k] = store[k];
          }
          return result;
        },
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, items);
        }
      }
    }
  };
}

describe("storage helpers", () => {
  beforeEach(() => {
    setupChromeStorageMock();
  });

  it("saves and retrieves Profile with default EEO answers", async () => {
    const profile = {
      ...DEFAULT_PROFILE,
      fullName: "Grace Hopper",
      email: "grace@example.com",
      skills: ["COBOL", "Compilers"]
    };
    await saveProfile(profile);
    const loaded = await getProfile();
    expect(loaded.fullName).toBe("Grace Hopper");
    expect(loaded.eeo.gender).toBe("Decline to answer");
    expect(loaded.skills).toEqual(["COBOL", "Compilers"]);
  });

  it("saves and retrieves SearchPreferences", async () => {
    const prefs = {
      ...DEFAULT_SEARCH_PREFERENCES,
      roles: ["Backend Engineer"],
      locations: ["Remote"],
      remote: true,
      keywordsInclude: ["TypeScript"]
    };
    await saveSearchPreferences(prefs);
    const loaded = await getSearchPreferences();
    expect(loaded.roles).toEqual(["Backend Engineer"]);
    expect(loaded.remote).toBe(true);
  });

  it("manages multiple labeled resumes and default selection", async () => {
    const r1: StoredResume = {
      id: "r1",
      label: "Backend",
      fileName: "backend.pdf",
      base64Data: "AQID",
      extractedText: "Node.js PostgreSQL",
      isDefault: false,
      uploadedAt: "2026-12-03T00:00:00Z"
    };
    const r2: StoredResume = {
      id: "r2",
      label: "Full Stack",
      fileName: "fullstack.pdf",
      base64Data: "BAUG",
      extractedText: "React TypeScript",
      isDefault: true,
      uploadedAt: "2026-12-03T00:00:00Z"
    };

    await saveResume(r1);
    await saveResume(r2);
    let list = await getResumes();
    expect(list).toHaveLength(2);
    expect(list.find((r) => r.id === "r2")?.isDefault).toBe(true);
    expect(await getActiveResumeText()).toBe("React TypeScript");

    list = await setDefaultResume("r1");
    expect(list.find((r) => r.id === "r1")?.isDefault).toBe(true);
    expect(await getActiveResumeText()).toBe("Node.js PostgreSQL");

    list = await deleteResume("r1");
    expect(list).toHaveLength(1);
    expect(list[0].isDefault).toBe(true);
  });

  it("exports and imports profile JSON bundle", () => {
    const json = exportProfileBundle(
      { ...DEFAULT_PROFILE, fullName: "Linus" },
      { ...DEFAULT_SEARCH_PREFERENCES, remote: true }
    );
    const imported = importProfileBundle(json);
    expect(imported.profile.fullName).toBe("Linus");
    expect(imported.searchPreferences.remote).toBe(true);
  });
});
