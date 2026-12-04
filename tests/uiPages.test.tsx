// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot } from "react-dom/client";
import { App as PopupApp } from "../src/popup/App";
import { App as OptionsApp } from "../src/options/App";
import { App as TrackerApp } from "../src/tracker/App";

/** Mocks Chrome extension APIs for React UI page smoke tests. */
function setupUiChromeMock(): void {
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
        },
        clear: async () => {
          for (const k of Object.keys(store)) {
            delete store[k];
          }
        }
      }
    },
    tabs: {
      query: async () => [{ id: 1, url: "https://wellfound.com/jobs", title: "Wellfound Jobs" }],
      create: async () => ({}),
      sendMessage: async () => ({ ok: true, data: {} })
    },
    runtime: {
      getURL: (path: string) => `chrome-extension://test/${path}`,
      sendMessage: async () => ({ ok: true, data: {} })
    }
  };
}

describe("React UI pages mount without console errors", () => {
  beforeEach(() => {
    setupUiChromeMock();
    document.body.innerHTML = '<div id="root"></div>';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders Popup, Options, and Tracker pages cleanly", async () => {
    const errorSpy = vi.spyOn(console, "error");
    const container = document.getElementById("root") as HTMLElement;

    const popupRoot = createRoot(container);
    popupRoot.render(<PopupApp />);
    await new Promise((r) => setTimeout(r, 30));
    expect(container.textContent).toContain("ApplyPilot");
    popupRoot.unmount();

    const optionsRoot = createRoot(container);
    optionsRoot.render(<OptionsApp />);
    await new Promise((r) => setTimeout(r, 30));
    expect(container.textContent).toContain("ApplyPilot Profile Vault");
    optionsRoot.unmount();

    const trackerRoot = createRoot(container);
    trackerRoot.render(<TrackerApp />);
    await new Promise((r) => setTimeout(r, 30));
    expect(container.textContent).toContain("Application Tracker");
    trackerRoot.unmount();

    expect(errorSpy).not.toHaveBeenCalled();
  });
});
