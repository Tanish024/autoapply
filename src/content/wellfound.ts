import type { JobPosting, JobScore, SearchFilters } from "../types";
import { setNativeInputValue } from "../lib/formFiller";

/** Applies user-configured search filters to the currently open Wellfound jobs page. */
export function applyWellfoundFilters(filters: SearchFilters): { applied: string[] } {
  const applied: string[] = [];
  try {
    const roleInput = document.querySelector<HTMLInputElement>(
      "input[placeholder*='role' i], input[placeholder*='title' i], input[name*='role' i], input[aria-label*='role' i]"
    );
    if (roleInput && filters.role.trim()) {
      setNativeInputValue(roleInput, filters.role.trim());
      applied.push("role");
    }

    const locationInput = document.querySelector<HTMLInputElement>(
      "input[placeholder*='location' i], input[name*='location' i], input[aria-label*='location' i]"
    );
    if (locationInput && filters.location.trim()) {
      setNativeInputValue(locationInput, filters.location.trim());
      applied.push("location");
    }

    if (filters.remoteOnly) {
      const remoteCheckbox = document.querySelector<HTMLInputElement>(
        "input[type='checkbox'][name*='remote' i], input[type='checkbox'][aria-label*='remote' i]"
      );
      if (remoteCheckbox && !remoteCheckbox.checked) {
        remoteCheckbox.click();
        applied.push("remoteOnly");
      }
    }

    const salaryInput = document.querySelector<HTMLInputElement>(
      "input[placeholder*='salary' i], input[name*='salary' i], input[aria-label*='salary' i]"
    );
    if (salaryInput && filters.minSalary.trim()) {
      setNativeInputValue(salaryInput, filters.minSalary.trim());
      applied.push("minSalary");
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

/** Renders score badges onto matching Wellfound job cards on the page. */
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

      const badge = document.createElement("div");
      badge.className = "applypilot-score-badge";
      badge.textContent = `ApplyPilot Match: ${item.score}% — ${item.summary}`;
      badge.style.cssText =
        "margin-top:6px;padding:4px 8px;border-radius:6px;font-size:12px;font-weight:600;" +
        "background:#eef2ff;color:#1e3a8a;border:1px solid #c7d2fe;";
      card.prepend(badge);
      rendered += 1;
    }
    return rendered;
  } catch (error) {
    console.error("Failed to render Wellfound scores:", error);
    return rendered;
  }
}
