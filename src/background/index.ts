import type { ExtensionMessage, MessageResponse } from "../types";
import {
  findDuplicateApplication,
  getActiveResumeText,
  getApiKey,
  getClaudeModel,
  getJobAiCache,
  getProfile,
  getResumes,
  getTrackedApplications,
  saveJobAiCache,
  upsertTrackedApplication
} from "../lib/storage";
import {
  answerCustomQuestion,
  generateCoverLetter,
  scoreJobsWithClaude
} from "../lib/claude";

/** Handles user-triggered AI requests in the background service worker (with per-job-URL caching). */
async function processBackgroundMessage(
  message: ExtensionMessage
): Promise<MessageResponse> {
  try {
    if (message.type === "SCORE_JOBS") {
      const [apiKey, model, resumeText] = await Promise.all([
        getApiKey(),
        getClaudeModel(),
        getActiveResumeText()
      ]);
      const scores = await scoreJobsWithClaude(apiKey, resumeText, message.jobs, model);
      return { ok: true, data: scores };
    }

    if (message.type === "GENERATE_COVER_LETTER") {
      const cached = await getJobAiCache(message.jobUrl);
      if (cached?.coverLetter && !message.resumeId) {
        return { ok: true, data: { text: cached.coverLetter, cached: true } };
      }

      const [apiKey, model, profile, resumes, fallbackResumeText] = await Promise.all([
        getApiKey(),
        getClaudeModel(),
        getProfile(),
        getResumes(),
        getActiveResumeText()
      ]);

      const chosenResume = message.resumeId
        ? resumes.find((r) => r.id === message.resumeId)
        : resumes.find((r) => r.isDefault) ?? resumes[0];
      const resumeText = chosenResume?.extractedText?.trim() || fallbackResumeText;

      const text = await generateCoverLetter({
        apiKey,
        model,
        profile,
        resumeText,
        jobTitle: message.jobTitle,
        company: message.company,
        jobDescription: message.jobDescription
      });

      await saveJobAiCache(message.jobUrl, { coverLetter: text });
      return { ok: true, data: { text, cached: false } };
    }

    if (message.type === "ANSWER_CUSTOM_QUESTION") {
      const qKey = message.question.trim().toLowerCase();
      const cached = await getJobAiCache(message.jobUrl);
      const cachedAnswer = cached?.questionAnswers?.[qKey];
      if (cachedAnswer) {
        return { ok: true, data: { text: cachedAnswer, cached: true } };
      }

      const [apiKey, model, profile, resumeText] = await Promise.all([
        getApiKey(),
        getClaudeModel(),
        getProfile(),
        getActiveResumeText()
      ]);

      const text = await answerCustomQuestion({
        apiKey,
        model,
        profile,
        resumeText,
        jobTitle: message.jobTitle,
        company: message.company,
        jobDescription: message.jobDescription,
        question: message.question
      });

      await saveJobAiCache(message.jobUrl, {
        questionAnswers: { [qKey]: text }
      });
      return { ok: true, data: { text, cached: false } };
    }

    if (message.type === "CHECK_DUPLICATE_APPLICATION") {
      const existing = await getTrackedApplications();
      const duplicate = findDuplicateApplication(existing, {
        company: message.company,
        title: message.title,
        url: message.url
      });
      return { ok: true, data: duplicate };
    }

    if (message.type === "LOG_CONFIRMED_APPLICATION") {
      const updated = await upsertTrackedApplication(message.application);
      return { ok: true, data: updated };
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
    if (
      message.type === "SCORE_JOBS" ||
      message.type === "GENERATE_COVER_LETTER" ||
      message.type === "ANSWER_CUSTOM_QUESTION" ||
      message.type === "CHECK_DUPLICATE_APPLICATION" ||
      message.type === "LOG_CONFIRMED_APPLICATION"
    ) {
      void processBackgroundMessage(message).then(sendResponse);
      return true;
    }
    return false;
  }
);
