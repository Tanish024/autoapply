import type {
  JobPosting,
  JobScore,
  Profile,
  SearchPreferences,
  StoredResume
} from "../types";
import { evaluateJobMatch, type ResumeMatchResult } from "../lib/matcher";
import { ActionPacer, detectSafetyBlocker } from "../lib/pacing";
import { findLabelForElement, fuzzyMatchOption, setNativeValue } from "./autofillEngine";

export interface FilterDriveResult {
  applied: string[];
  warnings: string[];
  blockedReason?: string;
}

export interface CardScoreSummary {
  jobId: string;
  title: string;
  company: string;
  result: ResumeMatchResult;
}

export interface PageScoreResult {
  scoredCount: number;
  cards: CardScoreSummary[];
  blockedReason?: string;
}

let activeScrollCleanup: (() => void) | null = null;

/** Finds an interactive button or element by visible text or aria-label (never Submit/Apply). */
function findButtonByText(root: ParentNode, pattern: RegExp): HTMLElement | null {
  try {
    const candidates = Array.from(
      root.querySelectorAll<HTMLElement>("button:not([type='submit']), [role='button']")
    );
    return (
      candidates.find((el) => {
        const text = `${el.textContent ?? ""} ${el.getAttribute("aria-label") ?? ""}`.trim();
        if (/submit|apply now|easy apply/i.test(text)) {
          return false;
        }
        return pattern.test(text);
      }) ?? null
    );
  } catch (error) {
    console.error("Failed to find button by text:", error);
    return null;
  }
}

/** Finds an input or select control by label, aria-label, placeholder, or name. */
function findControlByLabel(
  doc: Document,
  pattern: RegExp,
  selector = "input, select"
): HTMLInputElement | HTMLSelectElement | null {
  try {
    const controls = Array.from(
      doc.querySelectorAll<HTMLInputElement | HTMLSelectElement>(selector)
    );
    for (const el of controls) {
      const labelEl = findLabelForElement(doc, el);
      const descriptor = [
        labelEl?.textContent ?? "",
        el.closest("label")?.textContent ?? "",
        el.getAttribute("aria-label") ?? "",
        el.getAttribute("placeholder") ?? "",
        el.name ?? "",
        el.id ?? ""
      ]
        .join(" ")
        .trim();
      if (pattern.test(descriptor)) {
        return el;
      }
    }
    return null;
  } catch (error) {
    console.error("Failed to find control by label:", error);
    return null;
  }
}

/** Drives the Wellfound filter UI using label/role selectors with human-like pacing. */
export async function driveWellfoundFilters(
  doc: Document,
  prefs: SearchPreferences,
  pacer: ActionPacer = new ActionPacer(),
  url = typeof window !== "undefined" ? window.location.href : "https://wellfound.com/jobs"
): Promise<FilterDriveResult> {
  const applied: string[] = [];
  const warnings: string[] = [];

  try {
    const safety = detectSafetyBlocker(doc, url);
    if (safety.blocked) {
      return { applied, warnings, blockedReason: safety.reason };
    }

    // 1. Open filter panel if a Filters button exists
    const openFilterBtn = findButtonByText(doc, /\bfilters?\b|open filters|all filters/i);
    if (openFilterBtn) {
      await pacer.waitBeforeAction();
      openFilterBtn.click();
    }

    // 2. Role filter
    if (prefs.roles.length > 0 && prefs.roles[0].trim()) {
      const roleCtrl = findControlByLabel(doc, /role|job title|title/i);
      if (roleCtrl instanceof HTMLInputElement) {
        await pacer.waitBeforeAction();
        setNativeValue(roleCtrl, prefs.roles[0].trim());
        roleCtrl.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        roleCtrl.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", bubbles: true }));
        applied.push("Role");
      } else {
        warnings.push("Couldn't set filter Role, please set it manually");
      }
    }

    // 3. Location filter
    if (prefs.locations.length > 0 && prefs.locations[0].trim()) {
      const locCtrl = findControlByLabel(doc, /location|city/i);
      if (locCtrl instanceof HTMLInputElement) {
        await pacer.waitBeforeAction();
        setNativeValue(locCtrl, prefs.locations[0].trim());
        locCtrl.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        locCtrl.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", bubbles: true }));
        applied.push("Location");
      } else {
        warnings.push("Couldn't set filter Location, please set it manually");
      }
    }

    // 4. Remote filter
    if (prefs.remote) {
      const remoteCtrl = findControlByLabel(doc, /remote/i, "input[type='checkbox']");
      if (remoteCtrl instanceof HTMLInputElement) {
        await pacer.waitBeforeAction();
        if (!remoteCtrl.checked) {
          remoteCtrl.click();
        }
        applied.push("Remote");
      } else {
        const remoteBtn = findButtonByText(doc, /remote/i);
        if (remoteBtn) {
          await pacer.waitBeforeAction();
          remoteBtn.click();
          applied.push("Remote");
        } else {
          warnings.push("Couldn't set filter Remote, please set it manually");
        }
      }
    }

    // 5. Experience level filter
    if (prefs.experienceLevel.trim()) {
      const expCtrl = findControlByLabel(doc, /experience|seniority/i);
      if (expCtrl instanceof HTMLSelectElement) {
        const options = Array.from(expCtrl.options).map((o) => o.textContent?.trim() || o.value);
        const idx = fuzzyMatchOption(prefs.experienceLevel, options);
        if (idx >= 0) {
          await pacer.waitBeforeAction();
          setNativeValue(expCtrl, expCtrl.options[idx].value);
          applied.push("Experience");
        } else {
          warnings.push("Couldn't set filter Experience, please set it manually");
        }
      } else if (expCtrl instanceof HTMLInputElement) {
        await pacer.waitBeforeAction();
        setNativeValue(expCtrl, prefs.experienceLevel.trim());
        applied.push("Experience");
      } else {
        warnings.push("Couldn't set filter Experience, please set it manually");
      }
    }

    // 6. Company size filter
    if (prefs.companySize.trim()) {
      const sizeCtrl = findControlByLabel(doc, /company size|employees|headcount/i);
      if (sizeCtrl instanceof HTMLSelectElement) {
        const options = Array.from(sizeCtrl.options).map((o) => o.textContent?.trim() || o.value);
        const idx = fuzzyMatchOption(prefs.companySize, options);
        if (idx >= 0) {
          await pacer.waitBeforeAction();
          setNativeValue(sizeCtrl, sizeCtrl.options[idx].value);
          applied.push("Company size");
        } else {
          warnings.push("Couldn't set filter Company size, please set it manually");
        }
      } else if (sizeCtrl instanceof HTMLInputElement) {
        await pacer.waitBeforeAction();
        setNativeValue(sizeCtrl, prefs.companySize.trim());
        applied.push("Company size");
      } else {
        warnings.push("Couldn't set filter Company size, please set it manually");
      }
    }

    // 7. Minimum salary filter (annualized USD if Wellfound salary input exists)
    if (prefs.minMonthlySalaryUsd !== undefined && prefs.minMonthlySalaryUsd > 0) {
      const salaryCtrl = findControlByLabel(doc, /salary|compensation|pay/i);
      if (salaryCtrl instanceof HTMLInputElement) {
        await pacer.waitBeforeAction();
        setNativeValue(salaryCtrl, String(prefs.minMonthlySalaryUsd * 12));
        applied.push("Min Salary");
      }
    }

    // 8. Confirm / apply filters (never clicks job Apply/Submit!)
    const confirmBtn = findButtonByText(doc, /^(apply filters|show results|done|save filters)$/i);
    if (confirmBtn) {
      await pacer.waitBeforeAction();
      confirmBtn.click();
    }

    return { applied, warnings };
  } catch (error) {
    console.error("Failed to drive Wellfound filters:", error);
    return { applied, warnings };
  }
}

/** Legacy synchronous filter helper kept for compatibility. */
export function applyWellfoundFilters(filters: SearchPreferences): { applied: string[] } {
  const applied: string[] = [];
  try {
    const roleInput = findControlByLabel(document, /role|title/i, "input");
    if (roleInput instanceof HTMLInputElement && filters.roles[0]?.trim()) {
      setNativeValue(roleInput, filters.roles[0].trim());
      applied.push("role");
    }
    return { applied };
  } catch (error) {
    console.error("Failed to apply Wellfound filters:", error);
    return { applied };
  }
}

/** Returns badge colors for green (70+), yellow (40-69), and red (<40). */
function getBadgePalette(score: number): { bg: string; fg: string; border: string } {
  try {
    if (score >= 70) {
      return { bg: "#dcfce7", fg: "#166534", border: "#86efac" };
    }
    if (score >= 40) {
      return { bg: "#fef9c3", fg: "#854d0e", border: "#fde047" };
    }
    return { bg: "#fee2e2", fg: "#991b1b", border: "#fca5a5" };
  } catch (error) {
    console.error("Failed to compute badge palette:", error);
    return { bg: "#eef2ff", fg: "#1e3a8a", border: "#c7d2fe" };
  }
}

/** Injects or updates the on-page side panel for an opened job showing match % and keywords. */
export function renderWellfoundSidePanel(
  doc: Document,
  jobTitle: string,
  result: ResumeMatchResult
): void {
  try {
    const existing = doc.getElementById("applypilot-side-panel");
    if (existing) {
      existing.remove();
    }
    const palette = getBadgePalette(result.score);
    const panel = doc.createElement("aside");
    panel.id = "applypilot-side-panel";
    panel.setAttribute("role", "complementary");
    panel.setAttribute("aria-label", "ApplyPilot Match Details");
    panel.style.cssText =
      `position:fixed;top:80px;right:16px;width:280px;z-index:99999;padding:12px;` +
      `border-radius:10px;background:#ffffff;border:2px solid ${palette.border};` +
      `box-shadow:0 8px 24px rgba(15,23,42,0.14);font-family:system-ui,sans-serif;font-size:12px;color:#0f172a;`;

    const header = doc.createElement("div");
    header.style.cssText = `display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:14px;padding:6px 8px;border-radius:6px;background:${palette.bg};color:${palette.fg};margin-bottom:8px;`;

    const titleSpan = doc.createElement("span");
    titleSpan.textContent = `${result.score}% Match — ${jobTitle}`;

    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", "Close ApplyPilot panel");
    closeBtn.style.cssText =
      "background:none;border:none;font-size:16px;font-weight:700;cursor:pointer;color:inherit;padding:0 4px;";
    closeBtn.addEventListener("click", () => panel.remove());

    header.append(titleSpan, closeBtn);

    const matchedDiv = doc.createElement("div");
    matchedDiv.style.marginBottom = "6px";
    matchedDiv.textContent = `Matched: ${result.matched.length > 0 ? result.matched.join(", ") : "None"}`;

    const missingDiv = doc.createElement("div");
    missingDiv.textContent = result.excludedReason
      ? result.excludedReason
      : `Missing: ${result.missing.length > 0 ? result.missing.join(", ") : "None"}`;

    panel.append(header, matchedDiv, missingDiv);
    doc.body.appendChild(panel);
  } catch (error) {
    console.error("Failed to render Wellfound side panel:", error);
  }
}

/** Reads only already-loaded Wellfound job cards, scores each with Part 5 scorer, and injects badges. */
export function scoreWellfoundCardsOnPage(
  doc: Document,
  profile: Profile,
  prefs: SearchPreferences,
  resumes: StoredResume[],
  url = typeof window !== "undefined" ? window.location.href : "https://wellfound.com/jobs"
): PageScoreResult {
  const cardsSummary: CardScoreSummary[] = [];
  try {
    const safety = detectSafetyBlocker(doc, url);
    if (safety.blocked) {
      return { scoredCount: 0, cards: [], blockedReason: safety.reason };
    }

    const cardNodes = Array.from(
      doc.querySelectorAll<HTMLElement>(
        "[data-test='StartupResult'], [data-test='JobSearchResult'], article, [role='listitem']"
      )
    );

    cardNodes.forEach((card, index) => {
      if (card.getAttribute("data-applypilot-scored") === "true") {
        return;
      }
      // Query job link/title in priority order (avoid matching company <h2> before job <a>).
      const titleEl =
        card.querySelector<HTMLElement>("a[href*='/jobs/']") ??
        card.querySelector<HTMLElement>("[data-test='JobTitle']") ??
        card.querySelector<HTMLElement>("h2, h3");
      const title = titleEl?.textContent?.trim() ?? "";
      if (!title) {
        return;
      }

      const companyEl =
        card.querySelector<HTMLElement>("a[href*='/company/']") ??
        card.querySelector<HTMLElement>("[data-test='StartupName']") ??
        card.querySelector<HTMLElement>("h2, h4");
      const company = companyEl?.textContent?.trim() || "Unknown Company";
      const snippet = (card.textContent ?? "").replace(/\s+/g, " ").trim();
      const jobId = card.getAttribute("data-applypilot-id") || `wf-card-${index}`;
      card.setAttribute("data-applypilot-id", jobId);
      card.setAttribute("data-applypilot-scored", "true");

      const evaluation = evaluateJobMatch(snippet, profile, prefs, resumes);
      const best = evaluation.bestResult;

      const existingBadge = card.querySelector<HTMLElement>(".applypilot-score-badge");
      if (existingBadge) {
        existingBadge.remove();
      }
      const palette = getBadgePalette(best.score);
      const badge = doc.createElement("div");
      badge.className = "applypilot-score-badge";
      badge.textContent = best.excludedReason
        ? `${best.score}% — ${best.excludedReason}`
        : `${best.score}% Match (${best.resumeLabel})`;
      badge.style.cssText =
        `margin-top:6px;padding:4px 8px;border-radius:6px;font-size:12px;font-weight:600;` +
        `background:${palette.bg};color:${palette.fg};border:1px solid ${palette.border};display:inline-block;`;
      card.prepend(badge);

      // Show side panel when user clicks a job card
      if (!card.getAttribute("data-applypilot-click-bound")) {
        card.setAttribute("data-applypilot-click-bound", "true");
        card.addEventListener("click", () => {
          renderWellfoundSidePanel(doc, title, best);
        });
      }

      cardsSummary.push({ jobId, title, company, result: best });
    });

    // If user already has a single job detail open, show the side panel immediately
    const openDetailTitle = doc.querySelector<HTMLElement>("main h1, [role='dialog'] h1, [role='dialog'] h2");
    if (openDetailTitle?.textContent?.trim()) {
      const detailText = (doc.querySelector("main, [role='dialog']")?.textContent ?? "").trim();
      if (detailText) {
        const evalDetail = evaluateJobMatch(detailText, profile, prefs, resumes);
        renderWellfoundSidePanel(doc, openDetailTitle.textContent.trim(), evalDetail.bestResult);
      }
    }

    return { scoredCount: cardsSummary.length, cards: cardsSummary };
  } catch (error) {
    console.error("Failed to score Wellfound cards:", error);
    return { scoredCount: cardsSummary.length, cards: cardsSummary };
  }
}

/** Starts scroll-triggered re-scoring while the feature is switched on. */
export function startWellfoundScrollScoring(
  doc: Document,
  profile: Profile,
  prefs: SearchPreferences,
  resumes: StoredResume[]
): void {
  try {
    stopWellfoundScrollScoring();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = (): void => {
      if (timer) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        const res = scoreWellfoundCardsOnPage(doc, profile, prefs, resumes);
        if (res.blockedReason) {
          stopWellfoundScrollScoring();
        }
      }, 400);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    activeScrollCleanup = () => {
      window.removeEventListener("scroll", onScroll);
      if (timer) {
        clearTimeout(timer);
      }
    };
  } catch (error) {
    console.error("Failed to start Wellfound scroll scoring:", error);
  }
}

/** Stops scroll-triggered Wellfound scoring. */
export function stopWellfoundScrollScoring(): void {
  try {
    if (activeScrollCleanup) {
      activeScrollCleanup();
      activeScrollCleanup = null;
    }
  } catch (error) {
    console.error("Failed to stop Wellfound scroll scoring:", error);
  }
}

/** Extracts visible job postings from the currently open Wellfound page. */
export function extractWellfoundJobs(): JobPosting[] {
  const jobs: JobPosting[] = [];
  try {
    const cards = Array.from(
      document.querySelectorAll<HTMLElement>(
        "[data-test='StartupResult'], [data-test='JobSearchResult'], article, [role='listitem']"
      )
    );

    cards.forEach((card, index) => {
      const titleEl =
        card.querySelector<HTMLElement>("a[href*='/jobs/']") ??
        card.querySelector<HTMLElement>("[data-test='JobTitle']") ??
        card.querySelector<HTMLElement>("h2, h3");
      const companyEl =
        card.querySelector<HTMLElement>("a[href*='/company/']") ??
        card.querySelector<HTMLElement>("[data-test='StartupName']") ??
        card.querySelector<HTMLElement>("h2, h4");
      const locationEl = card.querySelector<HTMLElement>("[data-test='Location'], span[class*='location']");
      const salaryEl = card.querySelector<HTMLElement>("[data-test='Salary'], span[class*='compensation']");
      const linkEl = card.querySelector<HTMLAnchorElement>("a[href*='/jobs/']");

      const title = titleEl?.textContent?.trim() ?? "";
      if (!title) {
        return;
      }

      const id = card.getAttribute("data-job-id") || `wf-${index}`;
      card.setAttribute("data-applypilot-id", id);

      jobs.push({
        id,
        title,
        company: companyEl?.textContent?.trim() || "Unknown Company",
        location: locationEl?.textContent?.trim() || "Unspecified",
        salary: salaryEl?.textContent?.trim(),
        description: card.textContent?.trim().slice(0, 1500) || title,
        url: linkEl?.href || window.location.href,
        platform: "wellfound"
      });
    });

    return jobs;
  } catch (error) {
    console.error("Failed to extract Wellfound jobs:", error);
    return jobs;
  }
}

/** Renders color-coded score badges onto matching Wellfound job cards on the page. */
export function renderWellfoundScores(scores: JobScore[]): number {
  let rendered = 0;
  try {
    for (const item of scores) {
      const card = document.querySelector<HTMLElement>(`[data-applypilot-id="${CSS.escape(item.jobId)}"]`);
      if (!card) {
        continue;
      }
      const existing = card.querySelector<HTMLElement>(".applypilot-score-badge");
      if (existing) {
        existing.remove();
      }

      const palette = getBadgePalette(item.score);
      const badge = document.createElement("div");
      badge.className = "applypilot-score-badge";
      badge.textContent = `ApplyPilot Match: ${item.score}% — ${item.summary}`;
      badge.style.cssText =
        `margin-top:6px;padding:4px 8px;border-radius:6px;font-size:12px;font-weight:600;` +
        `background:${palette.bg};color:${palette.fg};border:1px solid ${palette.border};`;
      card.prepend(badge);
      rendered += 1;
    }
    return rendered;
  } catch (error) {
    console.error("Failed to render Wellfound scores:", error);
    return rendered;
  }
}
