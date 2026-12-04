import type { ExtensionMessage, MessageResponse } from "../types";
import {
  findDuplicateApplication,
  getActiveResumeText,
  getApiKey,
  getAppSettings,
  getClaudeModel,
  getDailyAiUsage,
  getJobAiCache,
  getProfile,
  getResumes,
  getTrackedApplications,
  incrementDailyAiUsage,
  saveJobAiCache,
  upsertTrackedApplication
} from "../lib/storage";
import {
  answerCustomQuestion,
  generateCoverLetter,
  scoreJobsWithClaude
} from "../lib/claude";

const AI_CALL_TIMESTAMPS: number[] = [];
const MAX_AI_CALLS_PER_MINUTE = 10;

/** Enforces per-minute and daily AI call limits before making a live Claude API request. */
async function checkAiRateLimit(): Promise<void> {
  try {
    const now = Date.now();
    while (AI_CALL_TIMESTAMPS.length > 0 && now - AI_CALL_TIMESTAMPS[0] >= 60_000) {
      AI_CALL_TIMESTAMPS.shift();
    }
    if (AI_CALL_TIMESTAMPS.length >= MAX_AI_CALLS_PER_MINUTE) {
      throw new Error("AI rate limit reached (max 10 calls/minute). Please wait a moment.");
    }

    const [settings, usage] = await Promise.all([getAppSettings(), getDailyAiUsage()]);
    if (usage.count >= settings.dailyAiLimit) {
      throw new Error(
        `Daily AI call limit reached (${usage.count}/${settings.dailyAiLimit}). Increase it in Options if needed.`
      );
    }

    AI_CALL_TIMESTAMPS.push(now);
  } catch (error) {
    console.error("AI rate limit check:", error);
    throw error;
  }
}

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
      if (!apiKey.trim()) {
        throw new Error("Missing Claude API key. Please add your key in Options.");
      }
      await checkAiRateLimit();
      const scores = await scoreJobsWithClaude(apiKey, resumeText, message.jobs, model);
      await incrementDailyAiUsage();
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
      if (!apiKey.trim()) {
        throw new Error("Missing Claude API key. Please add your key in Options.");
      }
      await checkAiRateLimit();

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

      await Promise.all([
        saveJobAiCache(message.jobUrl, { coverLetter: text }),
        incrementDailyAiUsage()
      ]);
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
      if (!apiKey.trim()) {
        throw new Error("Missing Claude API key. Please add your key in Options.");
      }
      await checkAiRateLimit();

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

      await Promise.all([
        saveJobAiCache(message.jobUrl, {
          questionAnswers: { [qKey]: text }
        }),
        incrementDailyAiUsage()
      ]);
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
