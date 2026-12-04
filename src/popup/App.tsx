import { useEffect, useState } from "react";
import type {
  AutofillResult,
  ExtensionMessage,
  JobPosting,
  JobScore,
  MessageResponse,
  StoredResume,
  SupportedPlatform
} from "../types";
import { detectPlatform, getPlatformLabel } from "../lib/platform";
import {
  getProfile,
  getResumes,
  getSearchPreferences,
  upsertTrackedApplication
} from "../lib/storage";
import { evaluateJobMatch, type ResumeMatchResult } from "../lib/matcher";

interface DisplayedMatch {
  jobId: string;
  jobTitle: string;
  match: ResumeMatchResult;
}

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
  const [resumes, setResumes] = useState<StoredResume[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [matches, setMatches] = useState<DisplayedMatch[]>([]);
  const [jobs, setJobs] = useState<JobPosting[]>([]);

  useEffect(() => {
    /** Inspects the currently open tab and loads stored resumes on popup open. */
    async function initPopup(): Promise<void> {
      try {
        const [[tab], storedResumes] = await Promise.all([
          chrome.tabs.query({ active: true, currentWindow: true }),
          getResumes()
        ]);
        const url = tab?.url ?? "";
        setPageUrl(url);
        setPageTitle(tab?.title ?? "");
        setPlatform(detectPlatform(url));
        setResumes(storedResumes);
        const def = storedResumes.find((r) => r.isDefault) ?? storedResumes[0];
        if (def) {
          setSelectedResumeId(def.id);
        }
      } catch (error) {
        console.error("Failed to initialize popup:", error);
      }
    }
    void initPopup();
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

  /** Scores jobs on the open tab using rule-based matching (no API) and auto-picks best resume. */
  async function handleScoreJobs(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Extracting jobs from page...");
      const extractRes = await sendToActiveTab<JobPosting[]>({ type: "EXTRACT_JOBS" });
      if (!extractRes.ok || !extractRes.data?.length) {
        setStatus(extractRes.error ?? "No jobs found on this page.");
        return;
      }

      const extractedJobs = extractRes.data;
      setJobs(extractedJobs);

      const [profile, prefs, storedResumes] = await Promise.all([
        getProfile(),
        getSearchPreferences(),
        getResumes()
      ]);
      setResumes(storedResumes);

      const evaluated: DisplayedMatch[] = extractedJobs.map((job) => {
        const evalResult = evaluateJobMatch(job.description, profile, prefs, storedResumes);
        return {
          jobId: job.id,
          jobTitle: job.title,
          match: evalResult.bestResult
        };
      });

      setMatches(evaluated);

      // Auto-select highest-scoring resume from the first/primary job
      const topEval = evaluateJobMatch(
        extractedJobs[0].description,
        profile,
        prefs,
        storedResumes
      );
      if (topEval.bestResumeId) {
        setSelectedResumeId(topEval.bestResumeId);
      }

      if (platform === "wellfound") {
        const badgeScores: JobScore[] = evaluated.map((item) => ({
          jobId: item.jobId,
          score: item.match.score,
          summary:
            item.match.excludedReason ??
            `Best: ${item.match.resumeLabel} (${item.match.matched.length} matched)`,
          matchedSkills: item.match.matched,
          missingSkills: item.match.missing
        }));
        await sendToActiveTab({ type: "RENDER_JOB_SCORES", scores: badgeScores });
      }

      setStatus(
        topEval.bestResumeId
          ? `Scored ${evaluated.length} job(s). Auto-selected "${topEval.bestResult.resumeLabel}" (${topEval.bestResult.score}%).`
          : `Scored ${evaluated.length} job(s).`
      );
    } catch (error) {
      console.error("Score action error:", error);
      setStatus("Error scoring jobs.");
    } finally {
      setBusy(false);
    }
  }

  /** Autofills application fields using the selected resume without ever submitting. */
  async function handleAutofill(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Autofilling application fields...");
      const [profile, storedResumes] = await Promise.all([getProfile(), getResumes()]);
      const chosenResume =
        storedResumes.find((r) => r.id === selectedResumeId) ??
        storedResumes.find((r) => r.isDefault) ??
        storedResumes[0] ??
        null;

      const res = await sendToActiveTab<AutofillResult>({
        type: "AUTOFILL_FORM",
        profile,
        resume: chosenResume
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
      const topScore = matches[0]?.match.score;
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

      {resumes.length > 0 && (
        <label className="picker-row">
          Resume for Autofill
          <select
            className="picker-select"
            value={selectedResumeId}
            onChange={(e) => setSelectedResumeId(e.target.value)}
          >
            {resumes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label} ({r.fileName})
              </option>
            ))}
          </select>
        </label>
      )}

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
        Score Match on Page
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

      {matches.length > 0 && (
        <div className="scores-list">
          {matches.map((item) => (
            <div className={`score-item ${item.match.color}`} key={item.jobId}>
              <strong>
                {item.match.score}% — {item.jobTitle}
              </strong>
              {item.match.excludedReason ? (
                <div className="kw-line">{item.match.excludedReason}</div>
              ) : (
                <>
                  <div className="kw-line">
                    <strong>Matched:</strong>{" "}
                    {item.match.matched.length > 0 ? item.match.matched.join(", ") : "None"}
                  </div>
                  <div className="kw-line">
                    <strong>Missing:</strong>{" "}
                    {item.match.missing.length > 0 ? item.match.missing.join(", ") : "None"}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="footer-links">
        <button className="link-btn" onClick={() => openExtensionPage("src/options/index.html")}>
          Options &amp; Resume
        </button>
        <button className="link-btn" onClick={() => openExtensionPage("src/tracker/index.html")}>
          Application Tracker
        </button>
      </div>
    </div>
  );
}
