import type { ExtensionMessage, MessageResponse } from "../types";
import { detectPlatform } from "../lib/platform";
import { detectSafetyBlocker } from "../lib/pacing";
import { getSiteAdapter } from "./adapters";
import { previewAutofillFields } from "./autofillEngine";
import { attachCustomQuestionAssistants } from "./customQuestions";
import { attachSubmissionDetector } from "./submissionDetector";
import {
  driveWellfoundFilters,
  extractWellfoundJobs,
  renderWellfoundScores,
  scoreWellfoundCardsOnPage,
  startWellfoundScrollScoring,
  stopWellfoundScrollScoring
} from "./wellfound";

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

    const safety = detectSafetyBlocker(document, window.location.href);
    if (safety.blocked) {
      stopWellfoundScrollScoring();
      sendResponse({ ok: false, error: safety.reason });
      return false;
    }

    if (message.type === "APPLY_WELLFOUND_FILTERS") {
      if (platform !== "wellfound") {
        sendResponse({ ok: false, error: "Search filters only apply on Wellfound pages." });
        return false;
      }
      void driveWellfoundFilters(document, message.filters).then((result) => {
        if (result.blockedReason) {
          sendResponse({ ok: false, error: result.blockedReason });
        } else {
          sendResponse({ ok: true, data: result });
        }
      });
      return true;
    }

    if (message.type === "SCORE_WELLFOUND_PAGE") {
      if (platform !== "wellfound") {
        sendResponse({ ok: false, error: "Wellfound card scoring only applies on wellfound.com." });
        return false;
      }
      const result = scoreWellfoundCardsOnPage(
        document,
        message.profile,
        message.prefs,
        message.resumes,
        window.location.href
      );
      if (result.blockedReason) {
        stopWellfoundScrollScoring();
        sendResponse({ ok: false, error: result.blockedReason });
        return false;
      }
      if (message.watchScroll) {
        startWellfoundScrollScoring(document, message.profile, message.prefs, message.resumes);
      } else {
        stopWellfoundScrollScoring();
      }
      sendResponse({ ok: true, data: result });
      return false;
    }

    if (message.type === "STOP_WELLFOUND_SCORING") {
      stopWellfoundScrollScoring();
      sendResponse({ ok: true, data: { stopped: true } });
      return false;
    }

    if (message.type === "EXTRACT_JOBS") {
      if (platform === "wellfound") {
        const listJobs = extractWellfoundJobs();
        if (listJobs.length > 0) {
          sendResponse({ ok: true, data: listJobs });
          return false;
        }
      }
      const adapter = getSiteAdapter(platform, window.location.href, document);
      const job = adapter.extractJob(document, window.location.href);
      sendResponse({ ok: true, data: job ? [job] : [] });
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
      const adapter = getSiteAdapter(platform, window.location.href, document);
      if (message.previewOnly) {
        const preview = previewAutofillFields(
          document,
          message.profile,
          message.resume ?? null,
          adapter
        );
        sendResponse({ ok: true, data: preview });
        return false;
      }
      const result = adapter.fill(document, message.profile, message.resume ?? null);
      const job = adapter.extractJob(document, window.location.href);
      attachCustomQuestionAssistants(document, {
        url: window.location.href,
        title: job?.title || document.title,
        company: job?.company || platform,
        description: job?.description || ""
      });
      attachSubmissionDetector(document, {
        url: window.location.href,
        title: job?.title || document.title,
        company: job?.company || platform,
        platform,
        resumeUsed: message.resume?.label
      });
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

// Attach submission detector on supported job/confirmation pages at load.
try {
  const initialPlatform = detectPlatform(window.location.href);
  if (initialPlatform !== "unsupported") {
    const adapter = getSiteAdapter(initialPlatform, window.location.href, document);
    const job = adapter.extractJob(document, window.location.href);
    attachSubmissionDetector(document, {
      url: window.location.href,
      title: job?.title || document.title,
      company: job?.company || initialPlatform,
      platform: initialPlatform
    });
  }
} catch (error) {
  console.error("Initial submission detector error:", error);
}
