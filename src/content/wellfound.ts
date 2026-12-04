import type { JobPosting, JobScore, SearchPreferences } from "../types";
import { setNativeInputValue } from "../lib/formFiller";

/** Applies user-configured search preferences to the currently open Wellfound jobs page. */
export function applyWellfoundFilters(filters: SearchPreferences): { applied: string[] } {
  const applied: string[] = [];
  try {
    const primaryRole = filters.roles[0]?.trim() ?? "";
    const roleInput = document.querySelector<HTMLInputElement>(
      "input[placeholder*='role' i], input[placeholder*='title' i], input[name*='role' i], input[aria-label*='role' i]"
    );
    if (roleInput && primaryRole) {
      setNativeInputValue(roleInput, primaryRole);
      applied.push("role");
    }

    const primaryLocation = filters.locations[0]?.trim() ?? "";
    const locationInput = document.querySelector<HTMLInputElement>(
      "input[placeholder*='location' i], input[name*='location' i], input[aria-label*='location' i]"
    );
    if (locationInput && primaryLocation) {
      setNativeInputValue(locationInput, primaryLocation);
      applied.push("location");
    }

    if (filters.remote) {
      const remoteCheckbox = document.querySelector<HTMLInputElement>(
        "input[type='checkbox'][name*='remote' i], input[type='checkbox'][aria-label*='remote' i]"
      );
      if (remoteCheckbox && !remoteCheckbox.checked) {
        remoteCheckbox.click();
        applied.push("remote");
      }
    }

    return { applied };
  } catch (error) {
    console.error("Failed to apply Wellfound filters:", error);
    return { applied };
  }
}

/** Extracts visible job postings from the currently open Wellfound page. */
export function extractWellfoundJobs(): JobPosting[] {
  const jobs: JobPosting[] = [];
  try {
    const cards = Array.from(
      document.querySelectorAll<HTMLElement>(
        "[data-test='StartupResult'], [data-test='JobSearchResult'], article, div[class*='jobCard']"
      )
    );

    cards.forEach((card, index) => {
      const titleEl = card.querySelector<HTMLElement>("a[href*='/jobs/'], h2, h3, [data-test='JobTitle']");
      const companyEl = card.querySelector<HTMLElement>("a[href*='/company/'], h4, [data-test='StartupName']");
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

    if (jobs.length === 0) {
      const heading = document.querySelector<HTMLElement>("h1, h2");
      const title = heading?.textContent?.trim() || document.title;
      jobs.push({
        id: "wf-current",
        title,
        company: "Wellfound Listing",
        location: "Unspecified",
        description: document.body.innerText.slice(0, 2000),
        url: window.location.href,
        platform: "wellfound"
      });
    }

    return jobs;
  } catch (error) {
    console.error("Failed to extract Wellfound jobs:", error);
    return jobs;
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
