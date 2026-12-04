import type {
  ExtensionMessage,
  MessageResponse,
  SupportedPlatform,
  TrackedApplication
} from "../types";

export interface SubmissionContext {
  title: string;
  company: string;
  url: string;
  platform: SupportedPlatform;
  resumeUsed?: string;
  score?: number;
}

/** Detects whether the current page is an application-submitted confirmation page. */
export function isSubmissionConfirmationPage(doc: Document, url: string): boolean {
  try {
    const lowerUrl = url.toLowerCase();
    if (/\/(thank-?you|thanks|confirmation|submitted)\b/.test(lowerUrl)) {
      return true;
    }
    const text = (doc.body?.textContent ?? "").toLowerCase();
    return /application\s+(has\s+been\s+)?submitted|thank you for applying|we('ve| have) received your application|application received/i.test(
      text
    );
  } catch (error) {
    console.error("Failed to detect submission confirmation page:", error);
    return false;
  }
}

/** Shows the "Mark as applied?" banner and logs ONLY after the user clicks Confirm. */
export async function showMarkAsAppliedBanner(
  doc: Document,
  context: SubmissionContext
): Promise<void> {
  try {
    if (doc.getElementById("applypilot-submission-banner")) {
      return;
    }

    let duplicateWarning = "";
    try {
      const dupRes = (await chrome.runtime.sendMessage({
        type: "CHECK_DUPLICATE_APPLICATION",
        company: context.company,
        title: context.title,
        url: context.url
      } satisfies ExtensionMessage)) as MessageResponse<TrackedApplication | null>;

      if (dupRes?.ok && dupRes.data) {
        const dateStr = new Date(dupRes.data.savedAt).toLocaleDateString();
        duplicateWarning = ` You already applied on ${dateStr}.`;
      }
    } catch (dupErr) {
      console.warn("Duplicate check skipped:", dupErr);
    }

    const banner = doc.createElement("div");
    banner.id = "applypilot-submission-banner";
    banner.setAttribute("role", "status");
    banner.style.cssText =
      "position:fixed;bottom:16px;right:16px;z-index:999999;padding:12px 14px;" +
      "border-radius:10px;background:#0f172a;color:#ffffff;font-family:system-ui,sans-serif;" +
      "font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,0.22);display:flex;align-items:center;gap:10px;";

    const msg = doc.createElement("span");
    msg.textContent = `Mark as applied? (${context.title} at ${context.company})${duplicateWarning}`;

    const confirmBtn = doc.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "applypilot-confirm-applied-btn";
    confirmBtn.textContent = "Confirm";
    confirmBtn.style.cssText =
      "padding:5px 10px;border-radius:6px;border:none;background:#22c55e;color:#ffffff;font-weight:600;cursor:pointer;";

    const dismissBtn = doc.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.className = "applypilot-dismiss-applied-btn";
    dismissBtn.textContent = "Dismiss";
    dismissBtn.style.cssText =
      "padding:5px 10px;border-radius:6px;border:1px solid #475569;background:transparent;color:#e2e8f0;cursor:pointer;";

    confirmBtn.addEventListener("click", () => {
      void (async () => {
        try {
          confirmBtn.disabled = true;
          await chrome.runtime.sendMessage({
            type: "LOG_CONFIRMED_APPLICATION",
            application: {
              id: `${context.platform}-${Date.now()}`,
              title: context.title,
              company: context.company,
              url: context.url,
              platform: context.platform,
              resumeUsed: context.resumeUsed,
              score: context.score,
              status: "Applied",
              savedAt: new Date().toISOString()
            }
          } satisfies ExtensionMessage);
          banner.remove();
        } catch (error) {
          console.error("Failed to log confirmed application:", error);
          confirmBtn.disabled = false;
        }
      })();
    });

    dismissBtn.addEventListener("click", () => {
      banner.remove();
    });

    banner.append(msg, confirmBtn, dismissBtn);
    doc.body.appendChild(banner);
  } catch (error) {
    console.error("Failed to show submission banner:", error);
  }
}

/** Attaches form submit listeners and checks confirmation pages on supported sites. */
export function attachSubmissionDetector(
  doc: Document,
  context: SubmissionContext
): void {
  try {
    if (isSubmissionConfirmationPage(doc, context.url)) {
      void showMarkAsAppliedBanner(doc, context);
    }

    const forms = Array.from(doc.querySelectorAll("form"));
    for (const form of forms) {
      if (form.getAttribute("data-applypilot-submit-bound") === "true") {
        continue;
      }
      form.setAttribute("data-applypilot-submit-bound", "true");
      form.addEventListener("submit", () => {
        void showMarkAsAppliedBanner(doc, context);
      });
    }
  } catch (error) {
    console.error("Failed to attach submission detector:", error);
  }
}
