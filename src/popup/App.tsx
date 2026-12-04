import { useEffect, useState } from "react";
import type {
  AppSettings,
  AutofillPreviewItem,
  AutofillResult,
  ExtensionMessage,
  JobPosting,
  MessageResponse,
  StoredResume,
  SupportedPlatform
} from "../types";
import { detectPlatform, getPlatformLabel } from "../lib/platform";
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_DAILY_CAP,
  findDuplicateApplication,
  getAppSettings,
  getDailyAiUsage,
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
  company: string;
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
  const [aiCount, setAiCount] = useState<number>(0);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [isError, setIsError] = useState<boolean>(false);
  const [fillPreview, setFillPreview] = useState<AutofillPreviewItem[] | null>(null);
  const [matches, setMatches] = useState<DisplayedMatch[]>([]);
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [coverNote, setCoverNote] = useState<string>("");
  const [duplicateNotice, setDuplicateNotice] = useState<string>("");

  useEffect(() => {
    /** Inspects the currently open tab and loads stored resumes & daily cap on popup open. */
    async function initPopup(): Promise<void> {
      try {
        const [[tab], storedResumes, loggedToday, cap, tracked, settings, aiUsage] = await Promise.all([
          chrome.tabs.query({ active: true, currentWindow: true }),
          getResumes(),
          getTodayLoggedCount(),
          getDailyApplicationCap(),
          getTrackedApplications(),
          getAppSettings(),
          getDailyAiUsage()
        ]);
        const url = tab?.url ?? "";
        const title = tab?.title ?? "";
        const detected = detectPlatform(url);
        setPageUrl(url);
        setPageTitle(title);
        setPlatform(detected);
        setResumes(storedResumes);
        setTodayCount(loggedToday);
        setDailyCap(cap);
        setAppSettings(settings);
        setAiCount(aiUsage.count);
        document.documentElement.dataset.theme = settings.theme;
        if (detected !== "unsupported" && !settings.enabledSites[detected]) {
          setStatus(`ApplyPilot is disabled for ${getPlatformLabel(detected)} in Options.`);
        }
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
      setIsError(false);
      setStatus("Applying your filters on Wellfound...");
      const filters = await getSearchPreferences();
      const res = await sendToActiveTab<FilterDriveResult>({
        type: "APPLY_WELLFOUND_FILTERS",
        filters
      });
      if (!res.ok || !res.data) {
        setIsError(true);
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
      setIsError(true);
      setStatus("Error applying filters.");
    } finally {
      setBusy(false);
    }
  }

  /** Scores loaded job cards / page with Part 5 scorer and auto-picks best resume. */
  async function handleScorePage(): Promise<void> {
    try {
      setBusy(true);
      setIsError(false);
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
          setIsError(true);
          setStatus(res.error ?? "Failed to score Wellfound page.");
          return;
        }
        const displayed: DisplayedMatch[] = res.data.cards.map((c) => ({
          jobId: c.jobId,
          jobTitle: c.title,
          company: c.company,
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
        setIsError(true);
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
          company: job.company,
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

  /** Autofills application fields using the selected resume, or previews first if Review-before-fill is on. */
  async function handleAutofill(forceFill = false): Promise<void> {
    try {
      setBusy(true);
      setIsError(false);
      const previewOnly = appSettings.reviewBeforeFill && !forceFill;
      setStatus(previewOnly ? "Previewing fields to fill..." : "Autofilling application fields...");
      const [profile, storedResumes] = await Promise.all([getProfile(), getResumes()]);
      const chosenResume =
        storedResumes.find((r) => r.id === selectedResumeId) ??
        storedResumes.find((r) => r.isDefault) ??
        storedResumes[0] ??
        null;

      const res = await sendToActiveTab<AutofillResult>({
        type: "AUTOFILL_FORM",
        profile,
        resume: chosenResume,
        previewOnly
      });
      if (!res.ok || !res.data) {
        setIsError(true);
        setStatus(res.error ?? "Autofill failed.");
        return;
      }
      if (previewOnly) {
        setFillPreview(res.data.previewItems ?? []);
        setStatus(`Preview: ${res.data.filledCount} field(s) ready. Confirm below to fill.`);
        return;
      }
      setFillPreview(null);
      setStatus(
        `${res.data.filledCount} filled, ${res.data.skippedFields.length} skipped. Review before submitting.`
      );
    } catch (error) {
      console.error("Autofill action error:", error);
      setIsError(true);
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
        setIsError(true);
        setStatus(aiRes.error ?? "Failed to generate cover note.");
        return;
      }
      setIsError(false);
      setCoverNote(aiRes.data.text);
      const updatedUsage = await getDailyAiUsage();
      setAiCount(updatedUsage.count);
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
      setIsError(false);
      const topScore = matches[0]?.match.score;
      const firstJob = jobs[0];
      const title = firstJob?.title || matches[0]?.jobTitle || pageTitle || "Untitled Role";
      const company = firstJob?.company || matches[0]?.company || getPlatformLabel(platform);
      const chosenResume = resumes.find((r) => r.id === selectedResumeId);

      const existing = await getTrackedApplications();
      const dup = findDuplicateApplication(existing, { company, title, url: pageUrl });
      const dupMsg = dup
        ? `You already applied on ${new Date(dup.savedAt).toLocaleDateString()}.`
        : "";
      if (dupMsg) {
        setDuplicateNotice(dupMsg);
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
      setStatus(dupMsg ? `Updated existing entry. ${dupMsg}` : "Saved to local Application Tracker.");
    } catch (error) {
      console.error("Save tracker error:", error);
      setIsError(true);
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
  const isSiteEnabled = isSupported && appSettings.enabledSites[platform];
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
          Logged: <strong>{todayCount}</strong>/{dailyCap} · AI: <strong>{aiCount}</strong>/{appSettings.dailyAiLimit}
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
        disabled={busy || !isSiteEnabled || platform !== "wellfound"}
        onClick={() => void handleApplyFilters()}
      >
        Apply my filters
      </button>

      <button
        className="btn primary"
        disabled={busy || !isSiteEnabled}
        onClick={() => void handleScorePage()}
      >
        Score this page
      </button>

      {platform === "wellfound" && isSiteEnabled && (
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
        disabled={busy || !isSiteEnabled}
        onClick={() => void handleAutofill(false)}
      >
        {appSettings.reviewBeforeFill ? "Preview Autofill" : "Autofill Form (Review Only)"}
      </button>

      <button
        className="btn"
        disabled={busy || !isSiteEnabled}
        onClick={() => void handleGenerateCoverNote()}
      >
        Generate Cover Note (AI)
      </button>

      <button
        className="btn"
        disabled={busy || !isSiteEnabled}
        onClick={() => void handleSaveToTracker()}
      >
        Save to Tracker
      </button>

      <div className={`status-box ${isError ? "error" : ""}`}>
        {busy ? `Working... ${status}` : status}
      </div>

      {fillPreview && (
        <div className="preview-box">
          <strong>Review Before Fill ({fillPreview.length} field(s))</strong>
          {fillPreview.length === 0 ? (
            <span>No matching empty fields detected.</span>
          ) : (
            fillPreview.map((item, idx) => (
              <div key={`${item.label}-${idx}`}>
                <strong>{item.label}:</strong> {item.value}
              </div>
            ))
          )}
          <div style={{ display: "flex", gap: "6px" }}>
            <button
              className="btn primary"
              disabled={busy || fillPreview.length === 0}
              onClick={() => void handleAutofill(true)}
            >
              Confirm &amp; Fill
            </button>
            <button className="btn" onClick={() => setFillPreview(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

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
              void (async () => {
                try {
                  await navigator.clipboard?.writeText(coverNote);
                  setIsError(false);
                  setStatus("Copied cover note to clipboard.");
                } catch (err) {
                  console.error("Clipboard copy failed:", err);
                  setIsError(true);
                  setStatus("Failed to copy cover note.");
                }
              })();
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
