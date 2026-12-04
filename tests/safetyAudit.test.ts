// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { previewAutofillFields, runAutofillEngine } from "../src/content/autofillEngine";
import { getSiteAdapter } from "../src/content/adapters";
import { driveWellfoundFilters } from "../src/content/wellfound";
import { ActionPacer } from "../src/lib/pacing";
import {
  clearAllData,
  DEFAULT_APP_SETTINGS,
  DEFAULT_PROFILE,
  DEFAULT_SEARCH_PREFERENCES,
  getAppSettings,
  getDailyAiUsage,
  incrementDailyAiUsage,
  saveAppSettings
} from "../src/lib/storage";

/** Sets up an in-memory chrome.storage.local mock with clear(). */
function setupStorageMock(): void {
  const store: Record<string, unknown> = {};
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      local: {
        get: async (keys: string | string[]) => {
          if (typeof keys === "string") {
            return { [keys]: store[keys] };
          }
          const out: Record<string, unknown> = {};
          for (const k of keys) {
            out[k] = store[k];
          }
          return out;
        },
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, items);
        },
        clear: async () => {
          for (const k of Object.keys(store)) {
            delete store[k];
          }
        }
      }
    }
  };
}

describe("safety, settings, and review-before-fill", () => {
  beforeEach(() => {
    setupStorageMock();
  });

  it("never clicks Submit or Apply buttons during autofill or Wellfound filter driving", async () => {
    document.body.innerHTML = `
      <form id="app_form">
        <label for="email">Email</label>
        <input id="email" type="email" />
        <button id="submit_btn" type="submit">Submit Application</button>
        <button id="apply_btn" type="button">Apply Now</button>
      </form>
    `;

    let submitClicked = false;
    let applyClicked = false;
    document.getElementById("submit_btn")?.addEventListener("click", () => {
      submitClicked = true;
    });
    document.getElementById("apply_btn")?.addEventListener("click", () => {
      applyClicked = true;
    });

    const profile = { ...DEFAULT_PROFILE, email: "ada@example.com" };
    runAutofillEngine(document, profile, null, getSiteAdapter("greenhouse"));

    await driveWellfoundFilters(
      document,
      { ...DEFAULT_SEARCH_PREFERENCES, roles: ["Engineer"] },
      new ActionPacer({ minDelayMs: 0, maxDelayMs: 0 }),
      "https://wellfound.com/jobs"
    );

    expect(submitClicked).toBe(false);
    expect(applyClicked).toBe(false);
  });

  it("previews fields without mutating DOM in review-before-fill mode", () => {
    document.body.innerHTML = `
      <form>
        <label for="email">Email</label>
        <input id="email" type="email" />
      </form>
    `;
    const profile = { ...DEFAULT_PROFILE, email: "ada@example.com" };
    const preview = previewAutofillFields(document, profile, null, getSiteAdapter("ashby"));

    expect(preview.filledCount).toBe(1);
    expect(preview.previewItems?.[0]).toEqual({ label: "Email", value: "ada@example.com" });
    expect((document.getElementById("email") as HTMLInputElement).value).toBe("");
  });

  it("persists per-site toggles, AI daily usage counter, and clears all data", async () => {
    await saveAppSettings({
      ...DEFAULT_APP_SETTINGS,
      enabledSites: { ...DEFAULT_APP_SETTINGS.enabledSites, lever: false },
      reviewBeforeFill: true,
      theme: "dark"
    });
    const loaded = await getAppSettings();
    expect(loaded.enabledSites.lever).toBe(false);
    expect(loaded.reviewBeforeFill).toBe(true);
    expect(loaded.theme).toBe("dark");

    await incrementDailyAiUsage();
    await incrementDailyAiUsage();
    expect((await getDailyAiUsage()).count).toBe(2);

    await clearAllData();
    expect((await getDailyAiUsage()).count).toBe(0);
    expect((await getAppSettings()).theme).toBe("light");
  });
});
