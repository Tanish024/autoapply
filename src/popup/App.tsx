import { useEffect, useState } from "react";
import type {
  AutofillResult,
  ExtensionMessage,
  JobPosting,
  JobScore,
  MessageResponse,
  SupportedPlatform
} from "../types";
import { detectPlatform, getPlatformLabel } from "../lib/platform";
import {
  getProfile,
  getResumes,
  getSearchPreferences,
  upsertTrackedApplication
} from "../lib/storage";

/** Sends a message to the currently active browser tab. */
async function sendToActiveTab<T>(message: ExtensionMessage): Promise<MessageResponse<T>> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      return { ok: false, error: "No active tab found." };
    }
    return (await chrome.tabs.sendMessage(tab.id, message)) as MessageResponse<T>;
  } catch (error) {
    console.error("Failed to message active tab:", error);
    return {
      ok: false,
      error: "Could not connect to the active tab. Refresh the job page and try again."
    };
  }
}

/** ApplyPilot popup component triggered by user clicks. */
export function App() {
  const [platform, setPlatform] = useState<SupportedPlatform>("unsupported");
  const [pageTitle, setPageTitle] = useState<string>("");
  const [pageUrl, setPageUrl] = useState<string>("");
  const [status, setStatus] = useState<string>("Ready.");
  const [busy, setBusy] = useState<boolean>(false);
  const [scores, setScores] = useState<JobScore[]>([]);
  const [jobs, setJobs] = useState<JobPosting[]>([]);

  useEffect(() => {
    /** Inspects the currently open tab on popup open. */
    async function inspectActiveTab(): Promise<void> {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const url = tab?.url ?? "";
        setPageUrl(url);
        setPageTitle(tab?.title ?? "");
        setPlatform(detectPlatform(url));
      } catch (error) {
        console.error("Failed to inspect active tab:", error);
      }
    }
    void inspectActiveTab();
  }, []);

  /** Applies saved search filters on the open Wellfound tab. */
  async function handleApplyFilters(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Applying Wellfound filters...");
      const filters = await getSearchPreferences();
      const res = await sendToActiveTab<{ applied: string[] }>({
        type: "APPLY_WELLFOUND_FILTERS",
        filters
      });
      if (!res.ok) {
        setStatus(res.error ?? "Failed to apply filters.");
        return;
      }
      const applied = res.data?.applied ?? [];
      setStatus(
        applied.length > 0
          ? `Applied filters: ${applied.join(", ")}`
          : "No matching filter inputs found on this page."
      );
    } catch (error) {
      console.error("Filter action error:", error);
      setStatus("Error applying filters.");
    } finally {
      setBusy(false);
    }
  }

  /** Extracts jobs from the open tab and scores them against the resume via Claude. */
  async function handleScoreJobs(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Extracting jobs from page...");
      const extractRes = await sendToActiveTab<JobPosting[]>({ type: "EXTRACT_JOBS" });
      if (!extractRes.ok || !extractRes.data?.length) {
        setStatus(extractRes.error ?? "No jobs found on this page.");
        return;
      }

      setJobs(extractRes.data);
      setStatus(`Scoring ${extractRes.data.length} job(s) with Claude...`);

      const scoreRes = (await chrome.runtime.sendMessage({
        type: "SCORE_JOBS",
        jobs: extractRes.data
      } satisfies ExtensionMessage)) as MessageResponse<JobScore[]>;

      if (!scoreRes.ok || !scoreRes.data) {
        setStatus(scoreRes.error ?? "Scoring failed.");
        return;
      }

      setScores(scoreRes.data);
      if (platform === "wellfound") {
        await sendToActiveTab({ type: "RENDER_JOB_SCORES", scores: scoreRes.data });
      }
      setStatus(`Scored ${scoreRes.data.length} job(s).`);
    } catch (error) {
      console.error("Score action error:", error);
      setStatus("Error scoring jobs.");
    } finally {
      setBusy(false);
    }
  }

  /** Autofills application fields on the open tab without ever submitting. */
  async function handleAutofill(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Autofilling application fields...");
      const [profile, resumes] = await Promise.all([getProfile(), getResumes()]);
      const defaultResume = resumes.find((r) => r.isDefault) ?? resumes[0] ?? null;
      const res = await sendToActiveTab<AutofillResult>({
        type: "AUTOFILL_FORM",
        profile,
        resume: defaultResume
      });
      if (!res.ok || !res.data) {
        setStatus(res.error ?? "Autofill failed.");
        return;
      }
      setStatus(
        `${res.data.filledCount} filled, ${res.data.skippedFields.length} skipped. Review before submitting.`
      );
    } catch (error) {
      console.error("Autofill action error:", error);
      setStatus("Error autofilling form.");
    } finally {
      setBusy(false);
    }
  }

  /** Saves the current job page to the local application tracker. */
  async function handleSaveToTracker(): Promise<void> {
    try {
      setBusy(true);
      const topScore = scores[0]?.score;
      const firstJob = jobs[0];
      await upsertTrackedApplication({
        id: `${platform}-${Date.now()}`,
        title: firstJob?.title || pageTitle || "Untitled Role",
        company: firstJob?.company || getPlatformLabel(platform),
        url: pageUrl,
        platform,
        score: topScore,
        status: "Saved",
        savedAt: new Date().toISOString()
      });
      setStatus("Saved to local Application Tracker.");
    } catch (error) {
      console.error("Save tracker error:", error);
      setStatus("Failed to save application.");
    } finally {
      setBusy(false);
    }
  }

  /** Opens an extension page (Options or Tracker) in a tab. */
  function openExtensionPage(path: string): void {
    try {
      void chrome.tabs.create({ url: chrome.runtime.getURL(path) });
    } catch (error) {
      console.error("Failed to open extension page:", error);
    }
  }

  const isSupported = platform !== "unsupported";

  return (
    <div className="popup-container">
      <div className="header">
        <h1 className="title">ApplyPilot</h1>
        <span className={`badge ${isSupported ? "" : "unsupported"}`}>
          {getPlatformLabel(platform)}
        </span>
      </div>

      <button
        className="btn"
        disabled={busy || platform !== "wellfound"}
        onClick={() => void handleApplyFilters()}
      >
        Apply Wellfound Filters
      </button>

      <button
        className="btn primary"
        disabled={busy || !isSupported}
        onClick={() => void handleScoreJobs()}
      >
        Score Jobs on Page
      </button>

      <button
        className="btn"
        disabled={busy || !isSupported}
        onClick={() => void handleAutofill()}
      >
        Autofill Form (Review Only)
      </button>

      <button
        className="btn"
        disabled={busy || !isSupported}
        onClick={() => void handleSaveToTracker()}
      >
        Save to Tracker
      </button>

      <div className="status-box">{status}</div>

      {scores.length > 0 && (
        <div className="scores-list">
          {scores.map((item) => (
            <div className="score-item" key={item.jobId}>
              <strong>{item.score}%</strong> — {item.summary}
            </div>
          ))}
        </div>
      )}

      <div className="footer-links">
        <button className="link-btn" onClick={() => openExtensionPage("src/options/index.html")}>
          Options & Resume
        </button>
        <button className="link-btn" onClick={() => openExtensionPage("src/tracker/index.html")}>
          Application Tracker
        </button>
      </div>
    </div>
  );
}
