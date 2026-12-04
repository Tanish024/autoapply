import type { AutofillResult, JobPosting, Profile, StoredResume } from "../../types";
import { detectPlatform } from "../../lib/platform";
import { findLabelForElement } from "../autofillEngine";
import { fillEeoControl, fillWithFallback, type SiteJobAdapter } from "./base";

/** Greenhouse adapter supporting boards.greenhouse.io & job-boards.greenhouse.io, custom questions, and EEO. */
export const greenhouseAdapter: SiteJobAdapter = {
  platform: "greenhouse",

  detect: (url: string, doc: Document): boolean => {
    try {
      if (detectPlatform(url) === "greenhouse") {
        return true;
      }
      return Boolean(
        doc.querySelector("form#application_form, form#application, [data-source='greenhouse']")
      );
    } catch (error) {
      console.error("Greenhouse detect error:", error);
      return false;
    }
  },

  getFormRoot: (doc: Document): ParentNode => {
    try {
      return doc.querySelector("form#application_form, form#application, main form, form") ?? doc.body;
    } catch (error) {
      console.error("Greenhouse getFormRoot error:", error);
      return doc.body;
    }
  },

  getExtraDescriptor: (element: HTMLElement): string => {
    try {
      const container = element.closest("div, fieldset, section, li");
      return container?.querySelector("label, legend")?.textContent ?? "";
    } catch (error) {
      console.error("Greenhouse descriptor error:", error);
      return "";
    }
  },

  fill: (doc: Document, profile: Profile, resume: StoredResume | null): AutofillResult => {
    return fillWithFallback(doc, profile, resume, greenhouseAdapter, (root, result) => {
      // Ensure EEO section selects default cleanly using profile.eeo answers
      const selects = Array.from(root.querySelectorAll<HTMLSelectElement>("select"));
      for (const select of selects) {
        const label =
          findLabelForElement(doc, select)?.textContent ||
          select.getAttribute("aria-label") ||
          select.closest("fieldset, div")?.querySelector("label, legend")?.textContent ||
          "";
        if (/gender/i.test(label)) {
          fillEeoControl(select, profile.eeo.gender, "EEO Gender", result);
        } else if (/race|ethnicity/i.test(label)) {
          fillEeoControl(select, profile.eeo.ethnicity, "EEO Ethnicity", result);
        } else if (/veteran/i.test(label)) {
          fillEeoControl(select, profile.eeo.veteranStatus, "EEO Veteran", result);
        } else if (/disability/i.test(label)) {
          fillEeoControl(select, profile.eeo.disabilityStatus, "EEO Disability", result);
        }
      }
    });
  },

  extractJob: (doc: Document, url: string): JobPosting | null => {
    try {
      const titleEl = doc.querySelector<HTMLElement>("h1, [role='heading'][aria-level='1']");
      const companyEl = doc.querySelector<HTMLElement>(
        "[aria-label*='company' i], header img[alt], meta[property='og:site_name']"
      );
      const locationEl = doc.querySelector<HTMLElement>(
        "[aria-label*='location' i], [data-testid='location'], .location"
      );
      const mainEl = doc.querySelector<HTMLElement>("main, #content, article") ?? doc.body;

      const title = titleEl?.textContent?.trim() || doc.title || "Greenhouse Role";
      const company =
        companyEl?.getAttribute("alt")?.trim() ||
        companyEl?.getAttribute("content")?.trim() ||
        companyEl?.textContent?.trim() ||
        "Greenhouse Company";

      return {
        id: "greenhouse-current",
        title,
        company,
        location: locationEl?.textContent?.trim() || "Unspecified",
        description: (mainEl.textContent || "").replace(/\s+/g, " ").trim().slice(0, 2500),
        url,
        platform: "greenhouse"
      };
    } catch (error) {
      console.error("Greenhouse extractJob error:", error);
      return null;
    }
  }
};
