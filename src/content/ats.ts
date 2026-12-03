import type { JobPosting, SupportedPlatform } from "../types";

/** Extracts job details from Greenhouse, Lever, or Ashby application pages. */
export function extractAtsJob(platform: SupportedPlatform): JobPosting[] {
  try {
    const titleEl = document.querySelector<HTMLElement>(
      "h1.app-title, .posting-headline h2, h1[class*='ashby'], h1"
    );
    const companyEl = document.querySelector<HTMLElement>(
      ".company-name, .main-header-logo img[alt], [data-qa='company-name']"
    );
    const locationEl = document.querySelector<HTMLElement>(
      ".location, .posting-categories .location, [data-qa='job-location']"
    );
    const descriptionEl = document.querySelector<HTMLElement>(
      "#content, .posting-page .content, main, article"
    );

    const title = titleEl?.textContent?.trim() || document.title || "Open Role";
    const company =
      companyEl?.textContent?.trim() ||
      companyEl?.getAttribute("alt")?.trim() ||
      window.location.hostname;

    return [
      {
        id: `${platform}-current`,
        title,
        company,
        location: locationEl?.textContent?.trim() || "Unspecified",
        description: (descriptionEl?.innerText || document.body.innerText).slice(0, 2500),
        url: window.location.href,
        platform
      }
    ];
  } catch (error) {
    console.error("Failed to extract ATS job details:", error);
    return [];
  }
}
