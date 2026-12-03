import type { AutofillResult, JobPosting, Profile, StoredResume } from "../../types";
import { detectPlatform } from "../../lib/platform";
import { highlightElement, setNativeValue } from "../autofillEngine";
import { fillWithFallback, type SiteJobAdapter } from "./base";

/** Lever adapter supporting jobs.lever.co, including the single "Full name" field. */
export const leverAdapter: SiteJobAdapter = {
  platform: "lever",

  detect: (url: string, doc: Document): boolean => {
    try {
      if (detectPlatform(url) === "lever") {
        return true;
      }
      return Boolean(doc.querySelector("form[action*='lever.co'], #application-form"));
    } catch (error) {
      console.error("Lever detect error:", error);
      return false;
    }
  },

  getFormRoot: (doc: Document): ParentNode => {
    try {
      return doc.querySelector("form#application-form, main form, form") ?? doc.body;
    } catch (error) {
      console.error("Lever getFormRoot error:", error);
      return doc.body;
    }
  },

  getExtraDescriptor: (element: HTMLElement): string => {
    try {
      const container = element.closest("li, div, fieldset");
      return container?.querySelector("label, [role='label'], span, p")?.textContent ?? "";
    } catch (error) {
      console.error("Lever descriptor error:", error);
      return "";
    }
  },

  fill: (doc: Document, profile: Profile, resume: StoredResume | null): AutofillResult => {
    return fillWithFallback(doc, profile, resume, leverAdapter, (root, result) => {
      // Lever uses a single "Full name" input (often name="name" or labeled "Full name")
      if (!profile.fullName.trim()) {
        return;
      }
      const nameInputs = Array.from(
        root.querySelectorAll<HTMLInputElement>("input[type='text'], input:not([type])")
      );
      for (const input of nameInputs) {
        if (input.value.trim().length > 0) {
          continue;
        }
        const label =
          (input.id ? doc.querySelector(`label[for="${input.id}"]`)?.textContent : "") ||
          input.closest("label, li, div")?.textContent ||
          input.name ||
          "";
        if (/full[\s_-]*name|^name$/i.test(label.trim())) {
          if (setNativeValue(input, profile.fullName.trim())) {
            highlightElement(input, "filled");
            result.filledFields.push("Full Name");
            result.filledCount = result.filledFields.length;
          }
        }
      }
    });
  },

  extractJob: (doc: Document, url: string): JobPosting | null => {
    try {
      const titleEl = doc.querySelector<HTMLElement>("h2, h1");
      const companyEl = doc.querySelector<HTMLElement>(
        "header img[alt], a[aria-label*='company' i], meta[property='og:site_name']"
      );
      const locationEl = doc.querySelector<HTMLElement>("[aria-label*='location' i], .location");
      const mainEl = doc.querySelector<HTMLElement>("main, article, form") ?? doc.body;

      const title = titleEl?.textContent?.trim() || doc.title || "Lever Role";
      const company =
        companyEl?.getAttribute("alt")?.trim() ||
        companyEl?.getAttribute("content")?.trim() ||
        companyEl?.textContent?.trim() ||
        "Lever Company";

      return {
        id: "lever-current",
        title,
        company,
        location: locationEl?.textContent?.trim() || "Unspecified",
        description: (mainEl.textContent || "").replace(/\s+/g, " ").trim().slice(0, 2500),
        url,
        platform: "lever"
      };
    } catch (error) {
      console.error("Lever extractJob error:", error);
      return null;
    }
  }
};
