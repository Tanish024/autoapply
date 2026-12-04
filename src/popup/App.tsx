import { useEffect, useState } from "react";
import type {
  AutofillResult,
  ExtensionMessage,
  JobPosting,
  MessageResponse,
  StoredResume,
  SupportedPlatform
} from "../types";
import { detectPlatform, getPlatformLabel } from "../lib/platform";
import {
  DEFAULT_DAILY_CAP,
  findDuplicateApplication,
  getDailyApplicationCap,
  getProfile,
  getResumes,
  getSearchPreferences,
  getTodayLoggedCount,
  getTrackedApplications,
  upsertTrackedApplication
} from "../lib/storage";
import { evaluateJobMatch, type ResumeMatchResult } from "../lib/matcher";
import type { FilterDriveResult, PageScoreResult } from "../content/wellfound";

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
  const [watchScroll, setWatchScroll] = useState<boolean>(false);
  const [todayCount, setTodayCount] = useState<number>(0);
  const [dailyCap, setDailyCap] = useState<number>(DEFAULT_DAILY_CAP);
  const [matches, setMatches] = useState<DisplayedMatch[]>([]);
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [coverNote, setCoverNote] = useState<string>("");
  const [duplicateNotice, setDuplicateNotice] = useState<string>("");

  useEffect(() => {
    /** Inspects the currently open tab and loads stored resumes & daily cap on popup open. */
    async function initPopup(): Promise<void> {
      try {
        const [[tab], storedResumes, loggedToday, cap, tracked] = await Promise.all([
          chrome.tabs.query({ active: true, currentWindow: true }),
          getResumes(),
          getTodayLoggedCount(),
          getDailyApplicationCap(),
          getTrackedApplications()
        ]);
        const url = tab?.url ?? "";
        const title = tab?.title ?? "";
        setPageUrl(url);
        setPageTitle(title);
        setPlatform(detectPlatform(url));
        setResumes(storedResumes);
        setTodayCount(loggedToday);
        setDailyCap(cap);
        const dup = findDuplicateApplication(tracked, {
          company: "",
          title,
          url
        });
        if (dup) {
          setDuplicateNotice(
            `You already applied on ${new Date(dup.savedAt).toLocaleDateString()}.`
          );
        }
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

  /** Drives Wellfound filter UI from SearchPreferences on user click. */
  async function handleApplyFilters(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Applying your filters on Wellfound...");
      const filters = await getSearchPreferences();
      const res = await sendToActiveTab<FilterDriveResult>({
        type: "APPLY_WELLFOUND_FILTERS",
        filters
      });
      if (!res.ok || !res.data) {
        setStatus(res.error ?? "Failed to apply filters.");
        return;
      }
      const { applied, warnings } = res.data;
      const parts: string[] = [];
      if (applied.length > 0) {
        parts.push(`Applied: ${applied.join(", ")}.`);
      }
      if (warnings.length > 0) {
        parts.push(warnings.join(" "));
      }
      setStatus(parts.join(" ") || "No filter changes needed.");
    } catch (error) {
      console.error("Filter action error:", error);
      setStatus("Error applying filters.");
    } finally {
      setBusy(false);
    }
  }

  /** Scores loaded job cards / page with Part 5 scorer and auto-picks best resume. */
  async function handleScorePage(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Scoring loaded jobs on this page...");
      const [profile, prefs, storedResumes] = await Promise.all([
        getProfile(),
        getSearchPreferences(),
        getResumes()
      ]);
      setResumes(storedResumes);

      if (platform === "wellfound") {
        const res = await sendToActiveTab<PageScoreResult>({
          type: "SCORE_WELLFOUND_PAGE",
          profile,
          prefs,
          resumes: storedResumes,
          watchScroll
        });
        if (!res.ok || !res.data) {
          setStatus(res.error ?? "Failed to score Wellfound page.");
          return;
        }
        const displayed: DisplayedMatch[] = res.data.cards.map((c) => ({
          jobId: c.jobId,
          jobTitle: c.title,
          match: c.result
        }));
        setMatches(displayed);
        if (res.data.cards[0]?.result.resumeId) {
          setSelectedResumeId(res.data.cards[0].result.resumeId);
        }
        setStatus(`Scored ${res.data.scoredCount} card(s) on Wellfound.`);
        return;
      }

      const extractRes = await sendToActiveTab<JobPosting[]>({ type: "EXTRACT_JOBS" });
      if (!extractRes.ok || !extractRes.data?.length) {
        setStatus(extractRes.error ?? "No jobs found on this page.");
        return;
      }

      const extractedJobs = extractRes.data;
      setJobs(extractedJobs);

      const evaluated: DisplayedMatch[] = extractedJobs.map((job) => {
        const evalResult = evaluateJobMatch(job.description, profile, prefs, storedResumes);
        return {
          jobId: job.id,
          jobTitle: job.title,
          match: evalResult.bestResult
        };
      });
      setMatches(evaluated);

      const topEval = evaluateJobMatch(
        extractedJobs[0].description,
        profile,
        prefs,
        storedResumes
      );
      if (topEval.bestResumeId) {
        setSelectedResumeId(topEval.bestResumeId);
      }
      setStatus(
        topEval.bestResumeId
          ? `Scored ${evaluated.length} job(s). Auto-selected "${topEval.bestResult.resumeLabel}" (${topEval.bestResult.score}%).`
          : `Scored ${evaluated.length} job(s).`
      );
    } catch (error) {
      console.error("Score action error:", error);
      setStatus("Error scoring page.");
    } finally {
      setBusy(false);
    }
  }

  /** Toggles scroll-triggered re-scoring on Wellfound. */
  async function handleToggleScroll(checked: boolean): Promise<void> {
    try {
      setWatchScroll(checked);
      if (!checked && platform === "wellfound") {
        await sendToActiveTab({ type: "STOP_WELLFOUND_SCORING" });
        setStatus("Scroll re-scoring paused.");
      }
    } catch (error) {
      console.error("Failed to toggle scroll scoring:", error);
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

  /** Generates a concise cover note via the background service worker (cached per job URL). */
  async function handleGenerateCoverNote(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Generating cover note with Claude...");
      const extractRes = await sendToActiveTab<JobPosting[]>({ type: "EXTRACT_JOBS" });
      const job = extractRes.data?.[0];

      const aiRes = (await chrome.runtime.sendMessage({
        type: "GENERATE_COVER_LETTER",
        jobUrl: job?.url || pageUrl,
        jobTitle: job?.title || pageTitle || "Open Role",
        company: job?.company || getPlatformLabel(platform),
        jobDescription: job?.description || pageTitle,
        resumeId: selectedResumeId || undefined
      } satisfies ExtensionMessage)) as MessageResponse<{ text: string; cached: boolean }>;

      if (!aiRes.ok || !aiRes.data?.text) {
        setStatus(aiRes.error ?? "Failed to generate cover note.");
        return;
      }
      setCoverNote(aiRes.data.text);
      setStatus(
        aiRes.data.cached
          ? "Loaded cached cover note for this job."
          : "Generated cover note (<=250 words). Edit or copy below."
      );
    } catch (error) {
      console.error("Cover note generation error:", error);
      setStatus("Error generating cover note.");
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
      const title = firstJob?.title || matches[0]?.jobTitle || pageTitle || "Untitled Role";
      const company = firstJob?.company || getPlatformLabel(platform);
      const chosenResume = resumes.find((r) => r.id === selectedResumeId);

      const existing = await getTrackedApplications();
      const dup = findDuplicateApplication(existing, { company, title, url: pageUrl });
      if (dup) {
        const msg = `You already applied on ${new Date(dup.savedAt).toLocaleDateString()}.`;
        setDuplicateNotice(msg);
      }

      await upsertTrackedApplication({
        id: dup?.id ?? `${platform}-${Date.now()}`,
        title,
        company,
        url: pageUrl,
        platform,
        resumeUsed: chosenResume?.label,
        score: topScore,
        status: dup?.status ?? "Saved",
        savedAt: dup?.savedAt ?? new Date().toISOString()
      });
      const updatedCount = await getTodayLoggedCount();
      setTodayCount(updatedCount);
      setStatus(dup ? `Updated existing entry. ${duplicateNotice || ""}` : "Saved to local Application Tracker.");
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
  const nearingCap = todayCount >= Math.floor(dailyCap * 0.8);

  return (
    <div className="popup-container">
      <div className="header">
        <h1 className="title">ApplyPilot</h1>
        <span className={`badge ${isSupported ? "" : "unsupported"}`}>
          {getPlatformLabel(platform)}
        </span>
      </div>

      <div className="notice-box">
        Automation may violate Wellfound&apos;s terms. Use at your own risk. You must review and
        submit every application yourself.
      </div>

      {duplicateNotice && <div className="notice-box">{duplicateNotice}</div>}

      <div className="cap-row">
        <span>
          Logged today: <strong>{todayCount}</strong> / {dailyCap}
        </span>
        {nearingCap && (
          <span className="cap-warn">
            {todayCount >= dailyCap ? "Daily cap reached!" : "Nearing daily cap"}
          </span>
        )}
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
        Apply my filters
      </button>

      <button
        className="btn primary"
        disabled={busy || !isSupported}
        onClick={() => void handleScorePage()}
      >
        Score this page
      </button>

      {platform === "wellfound" && (
        <label className="scroll-toggle">
          <input
            type="checkbox"
            checked={watchScroll}
            onChange={(e) => void handleToggleScroll(e.target.checked)}
          />
          Re-score new cards on scroll
        </label>
      )}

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
        onClick={() => void handleGenerateCoverNote()}
      >
        Generate Cover Note (AI)
      </button>

      <button
        className="btn"
        disabled={busy || !isSupported}
        onClick={() => void handleSaveToTracker()}
      >
        Save to Tracker
      </button>

      <div className="status-box">{status}</div>

      {coverNote && (
        <div className="picker-row">
          Cover Note Preview (Editable)
          <textarea
            className="picker-select"
            rows={5}
            value={coverNote}
            onChange={(e) => setCoverNote(e.target.value)}
          />
          <button
            className="btn secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(coverNote);
              setStatus("Copied cover note to clipboard.");
            }}
          >
            Copy Cover Note
          </button>
        </div>
      )}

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
