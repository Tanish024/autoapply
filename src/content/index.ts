import type { ExtensionMessage, MessageResponse } from "../types";
import { detectPlatform } from "../lib/platform";
import { runAutofillEngine } from "./autofillEngine";
import { getSiteAdapter } from "./adapters";
import {
  applyWellfoundFilters,
  extractWellfoundJobs,
  renderWellfoundScores
} from "./wellfound";
import { extractAtsJob } from "./ats";

/** Handles user-triggered messages from the ApplyPilot popup on the active tab. */
function handleContentMessage(
  message: ExtensionMessage,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: MessageResponse) => void
): boolean {
  try {
    const platform = detectPlatform(window.location.href);

    if (message.type === "GET_PAGE_INFO") {
      sendResponse({
        ok: true,
        data: {
          platform,
          url: window.location.href,
          title: document.title
        }
      });
      return false;
    }

    if (platform === "unsupported") {
      sendResponse({ ok: false, error: "This page is not a supported job platform." });
      return false;
    }

    if (message.type === "APPLY_WELLFOUND_FILTERS") {
      if (platform !== "wellfound") {
        sendResponse({ ok: false, error: "Search filters only apply on Wellfound pages." });
        return false;
      }
      const result = applyWellfoundFilters(message.filters);
      sendResponse({ ok: true, data: result });
      return false;
    }

    if (message.type === "EXTRACT_JOBS") {
      const jobs =
        platform === "wellfound" ? extractWellfoundJobs() : extractAtsJob(platform);
      sendResponse({ ok: true, data: jobs });
      return false;
    }

    if (message.type === "RENDER_JOB_SCORES") {
      const count =
        platform === "wellfound" ? renderWellfoundScores(message.scores) : 0;
      sendResponse({ ok: true, data: { rendered: count } });
      return false;
    }

    if (message.type === "AUTOFILL_FORM") {
      // Strictly fills fields only — never submits or clicks Apply.
      const adapter = getSiteAdapter(platform);
      const result = runAutofillEngine(document, message.profile, message.resume ?? null, adapter);
      sendResponse({ ok: true, data: result });
      return false;
    }

    sendResponse({ ok: false, error: "Unknown message type." });
    return false;
  } catch (error) {
    console.error("Content script error:", error);
    sendResponse({
      ok: false,
      error: error instanceof Error ? error.message : "Unexpected content script error."
    });
    return false;
  }
}

chrome.runtime.onMessage.addListener(handleContentMessage);
