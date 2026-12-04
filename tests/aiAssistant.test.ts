// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { attachCustomQuestionAssistants } from "../src/content/customQuestions";
import { getJobAiCache, saveJobAiCache } from "../src/lib/storage";

/** Creates an in-memory mock of chrome.storage.local and chrome.runtime.sendMessage. */
function setupChromeMocks(answerText: string): void {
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
    },
    runtime: {
      sendMessage: vi.fn().mockResolvedValue({
        ok: true,
        data: { text: answerText, cached: false }
      })
    }
  };
}

describe("AI custom questions and per-job-URL cache", () => {
  beforeEach(() => {
    setupChromeMocks("I built TypeScript and React apps for 5 years.");
  });

  it("caches AI cover letters and question answers per normalized job URL", async () => {
    const urlWithQuery = "https://boards.greenhouse.io/acme/jobs/123?gh_src=abc";
    await saveJobAiCache(urlWithQuery, { coverLetter: "Hello Acme" });
    await saveJobAiCache(urlWithQuery, {
      questionAnswers: { "why do you want to work here?": "Strong TypeScript fit." }
    });

    const cached = await getJobAiCache("https://boards.greenhouse.io/acme/jobs/123");
    expect(cached?.coverLetter).toBe("Hello Acme");
    expect(cached?.questionAnswers?.["why do you want to work here?"]).toBe(
      "Strong TypeScript fit."
    );
  });

  it("attaches Generate with AI button, editable preview, and Insert button for open-text questions", async () => {
    document.body.innerHTML = `
      <form>
        <label for="why_q">Why do you want to work here?</label>
        <textarea id="why_q"></textarea>
      </form>
    `;

    const count = attachCustomQuestionAssistants(document, {
      url: "https://boards.greenhouse.io/acme/jobs/123",
      title: "Frontend Engineer",
      company: "Acme",
      description: "React and TypeScript"
    });
    expect(count).toBe(1);

    const genBtn = document.querySelector<HTMLButtonElement>(".applypilot-ai-generate-btn");
    const preview = document.querySelector<HTMLTextAreaElement>(".applypilot-ai-preview");
    const insertBtn = document.querySelector<HTMLButtonElement>(".applypilot-ai-insert-btn");
    const targetTextarea = document.getElementById("why_q") as HTMLTextAreaElement;

    expect(genBtn).not.toBeNull();
    genBtn?.click();

    // Wait for async sendMessage promise to resolve
    await new Promise((r) => setTimeout(r, 10));

    expect(preview?.value).toBe("I built TypeScript and React apps for 5 years.");
    if (preview) {
      preview.value = "Edited: I built TypeScript and React apps.";
    }
    insertBtn?.click();

    expect(targetTextarea.value).toBe("Edited: I built TypeScript and React apps.");
  });
});
