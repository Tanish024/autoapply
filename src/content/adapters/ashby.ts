import type { AutofillResult, JobPosting, Profile, StoredResume } from "../../types";
import { detectPlatform } from "../../lib/platform";
import { fillWithFallback, type SiteJobAdapter } from "./base";

/** Ashby adapter supporting jobs.ashbyhq.com using resilient semantic selectors. */
export const ashbyAdapter: SiteJobAdapter = {
  platform: "ashby",

  detect: (url: string, doc: Document): boolean => {
    try {
      if (detectPlatform(url) === "ashby") {
        return true;
      }
      return Boolean(doc.querySelector("[data-ashby-job], form[action*='ashbyhq.com']"));
    } catch (error) {
      console.error("Ashby detect error:", error);
      return false;
    }
  },

  getFormRoot: (doc: Document): ParentNode => {
    try {
      return doc.querySelector("main form, form, [role='main']") ?? doc.body;
    } catch (error) {
      console.error("Ashby getFormRoot error:", error);
      return doc.body;
    }
  },

  getExtraDescriptor: (element: HTMLElement): string => {
    try {
      const container = element.closest("div, fieldset, section");
      return container?.querySelector("label, legend, span")?.textContent ?? "";
    } catch (error) {
      console.error("Ashby descriptor error:", error);
      return "";
    }
  },

  fill: (doc: Document, profile: Profile, resume: StoredResume | null): AutofillResult => {
    return fillWithFallback(doc, profile, resume, ashbyAdapter);
  },

  extractJob: (doc: Document, url: string): JobPosting | null => {
    try {
      const titleEl = doc.querySelector<HTMLElement>("h1, [role='heading'][aria-level='1']");
      const companyEl = doc.querySelector<HTMLElement>(
        "header img[alt], [aria-label*='company' i], meta[property='og:site_name']"
      );
      const locationEl = doc.querySelector<HTMLElement>("[aria-label*='location' i], .location");
      const mainEl = doc.querySelector<HTMLElement>("main, article") ?? doc.body;

      const title = titleEl?.textContent?.trim() || doc.title || "Ashby Role";
      const company =
        companyEl?.getAttribute("alt")?.trim() ||
        companyEl?.getAttribute("content")?.trim() ||
        companyEl?.textContent?.trim() ||
        "Ashby Company";

      return {
        id: "ashby-current",
        title,
        company,
        location: locationEl?.textContent?.trim() || "Unspecified",
        description: (mainEl.textContent || "").replace(/\s+/g, " ").trim().slice(0, 2500),
        url,
        platform: "ashby"
      };
    } catch (error) {
      console.error("Ashby extractJob error:", error);
      return null;
    }
  }
};
