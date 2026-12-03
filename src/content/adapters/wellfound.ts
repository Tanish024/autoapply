import type { AutofillResult, JobPosting, Profile, StoredResume } from "../../types";
import { detectPlatform } from "../../lib/platform";
import { highlightElement, setNativeValue } from "../autofillEngine";
import { fillWithFallback, type SiteJobAdapter } from "./base";

/** Builds a concise cover note from the user's Profile for Wellfound's note/message box. */
function buildCoverNote(profile: Profile): string {
  try {
    const skillsPart =
      profile.skills.length > 0 ? ` with experience in ${profile.skills.slice(0, 5).join(", ")}` : "";
    const expPart = profile.yearsOfExperience
      ? ` (${profile.yearsOfExperience} years of experience)`
      : "";
    return `Hi team, I'm ${profile.fullName || "a candidate"}${expPart}${skillsPart}. I'm excited about this role and would love to connect.`;
  } catch (error) {
    console.error("Failed to build cover note:", error);
    return "";
  }
}

/** Wellfound adapter supporting the job page, application modal, and note/cover message box. */
export const wellfoundAdapter: SiteJobAdapter = {
  platform: "wellfound",

  detect: (url: string, doc: Document): boolean => {
    try {
      if (detectPlatform(url) === "wellfound") {
        return true;
      }
      return Boolean(doc.querySelector("[role='dialog'] textarea, [data-test='JobApplicationModal']"));
    } catch (error) {
      console.error("Wellfound detect error:", error);
      return false;
    }
  },

  getFormRoot: (doc: Document): ParentNode => {
    try {
      return (
        doc.querySelector("[role='dialog'] form, [role='dialog'], [data-test='JobApplicationModal'], main form, form") ??
        doc.body
      );
    } catch (error) {
      console.error("Wellfound getFormRoot error:", error);
      return doc.body;
    }
  },

  getExtraDescriptor: (element: HTMLElement): string => {
    try {
      const container = element.closest("div, fieldset, section");
      return container?.querySelector("label, legend, p")?.textContent ?? "";
    } catch (error) {
      console.error("Wellfound descriptor error:", error);
      return "";
    }
  },

  fill: (doc: Document, profile: Profile, resume: StoredResume | null): AutofillResult => {
    return fillWithFallback(doc, profile, resume, wellfoundAdapter, (root, result) => {
      // Fill Wellfound's note / cover message textarea if empty
      const textareas = Array.from(root.querySelectorAll<HTMLTextAreaElement>("textarea"));
      const noteText = buildCoverNote(profile);
      if (!noteText) {
        return;
      }

      for (const textarea of textareas) {
        if (textarea.value.trim().length > 0) {
          continue;
        }
        const descriptor = [
          textarea.name,
          textarea.id,
          textarea.placeholder,
          textarea.getAttribute("aria-label") ?? "",
          textarea.id ? doc.querySelector(`label[for="${textarea.id}"]`)?.textContent ?? "" : "",
          textarea.closest("div")?.querySelector("label, p")?.textContent ?? ""
        ]
          .join(" ")
          .toLowerCase();

        if (/note|cover|message|interested|why|pitch|about/i.test(descriptor)) {
          if (setNativeValue(textarea, noteText)) {
            highlightElement(textarea, "filled");
            result.filledFields.push("Cover Note");
            result.filledCount = result.filledFields.length;
          }
        }
      }
    });
  },

  extractJob: (doc: Document, url: string): JobPosting | null => {
    try {
      const titleEl = doc.querySelector<HTMLElement>("h1, [role='heading'][aria-level='1'], h2");
      const companyEl = doc.querySelector<HTMLElement>(
        "a[href*='/company/'], [aria-label*='company' i], header img[alt]"
      );
      const locationEl = doc.querySelector<HTMLElement>("[aria-label*='location' i], [data-test='Location']");
      const mainEl = doc.querySelector<HTMLElement>("main, article, [role='dialog']") ?? doc.body;

      const title = titleEl?.textContent?.trim() || doc.title || "Wellfound Role";
      const company =
        companyEl?.textContent?.trim() ||
        companyEl?.getAttribute("alt")?.trim() ||
        "Wellfound Company";

      return {
        id: "wellfound-current",
        title,
        company,
        location: locationEl?.textContent?.trim() || "Unspecified",
        description: (mainEl.textContent || "").replace(/\s+/g, " ").trim().slice(0, 2500),
        url,
        platform: "wellfound"
      };
    } catch (error) {
      console.error("Wellfound extractJob error:", error);
      return null;
    }
  }
};
