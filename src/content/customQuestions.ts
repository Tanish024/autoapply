import type { ExtensionMessage, JobPosting, MessageResponse } from "../types";
import { detectFieldDescriptor, highlightElement, setNativeValue } from "./autofillEngine";

/** Detects open-text custom questions on the page and attaches a "Generate with AI" button next to each. */
export function attachCustomQuestionAssistants(
  doc: Document,
  jobContext: Pick<JobPosting, "url" | "title" | "company" | "description">
): number {
  let attached = 0;
  try {
    const textareas = Array.from(doc.querySelectorAll<HTMLTextAreaElement>("textarea"));

    for (const textarea of textareas) {
      if (textarea.disabled || textarea.readOnly) {
        continue;
      }
      if (textarea.closest(".applypilot-ai-box")) {
        continue;
      }
      if (textarea.getAttribute("data-applypilot-ai-bound") === "true") {
        continue;
      }

      const questionText = detectFieldDescriptor(textarea, doc);
      if (!questionText) {
        continue;
      }

      textarea.setAttribute("data-applypilot-ai-bound", "true");

      const container = doc.createElement("div");
      container.className = "applypilot-ai-box";
      container.style.cssText =
        "margin-top:6px;padding:8px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-family:system-ui,sans-serif;font-size:12px;";

      const genBtn = doc.createElement("button");
      genBtn.type = "button";
      genBtn.className = "applypilot-ai-generate-btn";
      genBtn.textContent = "Generate with AI";
      genBtn.style.cssText =
        "padding:4px 10px;border-radius:6px;border:1px solid #2563eb;background:#2563eb;color:#ffffff;font-size:12px;font-weight:600;cursor:pointer;";

      const statusEl = doc.createElement("span");
      statusEl.className = "applypilot-ai-status";
      statusEl.style.cssText = "margin-left:8px;color:#475569;";

      const previewWrap = doc.createElement("div");
      previewWrap.style.cssText = "display:none;margin-top:8px;";

      const previewArea = doc.createElement("textarea");
      previewArea.className = "applypilot-ai-preview";
      previewArea.rows = 4;
      previewArea.style.cssText =
        "width:100%;box-sizing:border-box;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;";

      const insertBtn = doc.createElement("button");
      insertBtn.type = "button";
      insertBtn.className = "applypilot-ai-insert-btn";
      insertBtn.textContent = "Insert";
      insertBtn.style.cssText =
        "margin-top:6px;padding:4px 10px;border-radius:6px;border:1px solid #16a34a;background:#16a34a;color:#ffffff;font-size:12px;font-weight:600;cursor:pointer;";

      insertBtn.addEventListener("click", () => {
        try {
          if (setNativeValue(textarea, previewArea.value)) {
            highlightElement(textarea, "filled");
            statusEl.textContent = "Inserted into field.";
          }
        } catch (error) {
          console.error("Failed to insert AI answer:", error);
        }
      });

      genBtn.addEventListener("click", () => {
        void (async () => {
          try {
            genBtn.disabled = true;
            statusEl.textContent = "Generating...";
            const res = (await chrome.runtime.sendMessage({
              type: "ANSWER_CUSTOM_QUESTION",
              jobUrl: jobContext.url,
              jobTitle: jobContext.title,
              company: jobContext.company,
              jobDescription: jobContext.description,
              question: questionText
            } satisfies ExtensionMessage)) as MessageResponse<{ text: string; cached: boolean }>;

            if (!res?.ok || !res.data?.text) {
              statusEl.textContent = res?.error ?? "Failed to generate answer.";
              statusEl.style.color = "#b91c1c";
              return;
            }

            previewArea.value = res.data.text;
            previewWrap.style.display = "block";
            statusEl.style.color = "#047857";
            statusEl.textContent = res.data.cached
              ? "Loaded cached answer. Edit and click Insert."
              : "Generated. Edit and click Insert.";
          } catch (error) {
            console.error("Custom question AI error:", error);
            statusEl.style.color = "#b91c1c";
            statusEl.textContent = "Error contacting background AI worker.";
          } finally {
            genBtn.disabled = false;
          }
        })();
      });

      previewWrap.append(previewArea, insertBtn);
      container.append(genBtn, statusEl, previewWrap);
      textarea.insertAdjacentElement("afterend", container);
      attached += 1;
    }

    return attached;
  } catch (error) {
    console.error("Failed to attach custom question assistants:", error);
    return attached;
  }
}
