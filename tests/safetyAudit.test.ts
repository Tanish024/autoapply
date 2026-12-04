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

  it("previews inputs, selects, radios, checkboxes, and special-char IDs without mutating DOM", () => {
    document.body.innerHTML = `
      <form>
        <label for="email:r1:">Email</label>
        <input id="email:r1:" type="email" />
        <label for="eeo_gender">Gender</label>
        <select id="eeo_gender">
          <option value="">Select</option>
          <option value="decline">Decline to answer</option>
        </select>
        <fieldset>
          <legend>Authorized to work?</legend>
          <label><input type="radio" name="auth" value="yes" /> Yes</label>
        </fieldset>
        <label for="auth_cb">Legally authorized to work</label>
        <input id="auth_cb" type="checkbox" />
      </form>
    `;
    const profile = {
      ...DEFAULT_PROFILE,
      email: "ada@example.com",
      workAuthorization: "Yes"
    };
    const preview = previewAutofillFields(document, profile, null, getSiteAdapter("ashby"));

    expect(preview.filledCount).toBe(4);
    expect(preview.previewItems).toEqual(
      expect.arrayContaining([
        { label: "Email", value: "ada@example.com" },
        { label: "EEO Gender", value: "Decline to answer" },
        { label: "Authorized to Work", value: "Yes" },
        { label: "Authorized to Work", value: "Checked" }
      ])
    );
    expect((document.getElementById("email:r1:") as HTMLInputElement).value).toBe("");
    expect((document.getElementById("eeo_gender") as HTMLSelectElement).value).toBe("");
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
