import type { AutofillResult, JobPosting, Profile, StoredResume, SupportedPlatform } from "../../types";
import {
  fuzzyMatchOption,
  highlightElement,
  runAutofillEngine,
  setNativeValue,
  type SiteAdapter
} from "../autofillEngine";

export interface SiteJobAdapter extends SiteAdapter {
  platform: SupportedPlatform;
  detect: (url: string, doc: Document) => boolean;
  fill: (doc: Document, profile: Profile, resume: StoredResume | null) => AutofillResult;
  extractJob: (doc: Document, url: string) => JobPosting | null;
}

/** Generic fallback adapter when a site-specific adapter fails. */
export const genericAdapter: SiteAdapter = {
  platform: "unsupported",
  getFormRoot: (doc: Document): ParentNode => {
    try {
      return doc.querySelector("form, main") ?? doc.body;
    } catch (error) {
      console.error("Generic adapter root error:", error);
      return doc.body;
    }
  }
};

/** Safe helper that runs an adapter's fill and falls back to the generic engine on error. */
export function fillWithFallback(
  doc: Document,
  profile: Profile,
  resume: StoredResume | null,
  adapter: SiteAdapter,
  postFill?: (root: ParentNode, result: AutofillResult) => void
): AutofillResult {
  try {
    const result = runAutofillEngine(doc, profile, resume, adapter);
    if (postFill) {
      postFill(adapter.getFormRoot(doc), result);
    }
    return result;
  } catch (error) {
    console.error(`Adapter ${adapter.platform} failed, falling back to generic engine:`, error);
    return runAutofillEngine(doc, profile, resume, {
      ...genericAdapter,
      platform: adapter.platform
    });
  }
}

/** Helper to match and fill an EEO select/radio element by label text. */
export function fillEeoControl(
  el: HTMLSelectElement,
  answer: string,
  label: string,
  result: AutofillResult
): void {
  try {
    if (!answer.trim() || (el.selectedIndex > 0 && el.value.trim().length > 0)) {
      return;
    }
    const options = Array.from(el.options).map((o) => o.textContent?.trim() || o.value);
    const idx = fuzzyMatchOption(answer, options);
    if (idx >= 0 && setNativeValue(el, el.options[idx].value)) {
      highlightElement(el, "filled");
      result.filledFields.push(label);
      result.filledCount = result.filledFields.length;
    }
  } catch (error) {
    console.error("Failed to fill EEO control:", error);
  }
}
