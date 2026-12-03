import type { ExtensionMessage, MessageResponse } from "../types";
import { getActiveResumeText, getApiKey } from "../lib/storage";
import { scoreJobsWithClaude } from "../lib/claude";

/** Handles user-triggered background requests (no background crawling or timers). */
async function processBackgroundMessage(
  message: ExtensionMessage
): Promise<MessageResponse> {
  try {
    if (message.type === "SCORE_JOBS") {
      const [apiKey, resumeText] = await Promise.all([getApiKey(), getActiveResumeText()]);
      const scores = await scoreJobsWithClaude(apiKey, resumeText, message.jobs);
      return { ok: true, data: scores };
    }
    return { ok: false, error: "Unsupported background message." };
  } catch (error) {
    console.error("Background worker error:", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Unexpected background error."
    };
  }
}

chrome.runtime.onMessage.addListener(
  (
    message: ExtensionMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: MessageResponse) => void
  ): boolean => {
    if (message.type === "SCORE_JOBS") {
      void processBackgroundMessage(message).then(sendResponse);
      return true;
    }
    return false;
  }
);
