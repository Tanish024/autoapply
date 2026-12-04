import type {
  AutofillPreviewItem,
  AutofillResult,
  Profile,
  StoredResume,
  SupportedPlatform
} from "../types";
import { matchProfileField } from "../lib/fieldMap";
import { base64ToUint8Array } from "../lib/base64";

export interface SiteAdapter {
  platform: SupportedPlatform;
  getFormRoot: (doc: Document) => ParentNode;
  getExtraDescriptor?: (element: HTMLElement) => string;
}

/** Highlights a form element light green (filled) or yellow (unmatched/skipped). */
export function highlightElement(element: HTMLElement, status: "filled" | "unmatched"): void {
  try {
    if (status === "filled") {
      element.style.backgroundColor = "#dcfce7";
      element.style.outline = "2px solid #22c55e";
      element.setAttribute("data-applypilot-status", "filled");
    } else {
      element.style.backgroundColor = "#fef9c3";
      element.style.outline = "2px solid #eab308";
      element.setAttribute("data-applypilot-status", "unmatched");
    }
  } catch (error) {
    console.error("Failed to highlight element:", error);
  }
}

/** Dispatches input, change, and blur events for React/Vue compatibility. */
export function dispatchFieldEvents(element: HTMLElement): void {
  try {
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.dispatchEvent(new Event("blur", { bubbles: true }));
  } catch (error) {
    console.error("Failed to dispatch field events:", error);
  }
}

/** Sets a text input, textarea, or select value using the native prototype setter. */
export function setNativeValue(
  element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string
): boolean {
  try {
    const prototype =
      element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : element instanceof HTMLSelectElement
          ? HTMLSelectElement.prototype
          : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    if (descriptor?.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
    dispatchFieldEvents(element);
    return true;
  } catch (error) {
    console.error("Failed to set native value:", error);
    return false;
  }
}

/** Safely looks up a label[for=...] element without throwing on special ID characters. */
export function findLabelForElement(
  doc: Document,
  element: HTMLElement
): HTMLLabelElement | null {
  try {
    const id = element.id;
    if (!id) {
      return null;
    }
    const escapedId =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(id)
        : id.replace(/["\\]/g, "\\$&");
    return doc.querySelector<HTMLLabelElement>(`label[for="${escapedId}"]`);
  } catch (error) {
    console.error("Failed to find label for element:", error);
    return null;
  }
}

/** Collects label, aria-label, placeholder, name, id, and nearby text for a field. */
export function detectFieldDescriptor(
  element: HTMLElement,
  doc: Document,
  adapter?: SiteAdapter
): string {
  try {
    const id = element.id;
    const labelEl = findLabelForElement(doc, element);
    const parentLabel = element.closest("label");
    const fieldsetLegend = element.closest("fieldset")?.querySelector("legend");
    const prevText = element.previousElementSibling?.textContent ?? "";
    const parentEl = element.parentElement;
    const isSingleFieldWrapper =
      parentEl &&
      parentEl.tagName !== "FORM" &&
      parentEl.tagName !== "BODY" &&
      parentEl.querySelectorAll("input, select, textarea").length <= 1;
    const parentText = isSingleFieldWrapper
      ? (parentEl.querySelector("label, span, p, div")?.textContent ?? "")
      : "";
    const extra = adapter?.getExtraDescriptor ? adapter.getExtraDescriptor(element) : "";

    return [
      element.getAttribute("name") ?? "",
      id,
      element.getAttribute("placeholder") ?? "",
      element.getAttribute("aria-label") ?? "",
      labelEl?.textContent ?? "",
      parentLabel?.textContent ?? "",
      fieldsetLegend?.textContent ?? "",
      prevText,
      parentText,
      extra
    ]
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  } catch (error) {
    console.error("Failed to detect field descriptor:", error);
    return element.getAttribute("name") ?? element.id ?? "";
  }
}

/** Fuzzy-matches a target string against candidate option labels. */
export function fuzzyMatchOption(target: string, candidates: string[]): number {
  try {
    const normTarget = target.trim().toLowerCase();
    if (!normTarget || candidates.length === 0) {
      return -1;
    }

    // 1. Exact match
    const exactIdx = candidates.findIndex((c) => c.trim().toLowerCase() === normTarget);
    if (exactIdx >= 0) {
      return exactIdx;
    }

    // 2. Substring match
    const subIdx = candidates.findIndex((c) => {
      const nc = c.trim().toLowerCase();
      return nc.includes(normTarget) || normTarget.includes(nc);
    });
    if (subIdx >= 0) {
      return subIdx;
    }

    // 3. Token overlap score
    const targetTokens = normTarget.split(/\s+/).filter(Boolean);
    let bestIdx = -1;
    let bestScore = 0;
    candidates.forEach((c, idx) => {
      const cTokens = c.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const overlap = targetTokens.filter((t) => cTokens.includes(t)).length;
      const score = overlap / Math.max(targetTokens.length, cTokens.length, 1);
      if (score > bestScore && score >= 0.4) {
        bestScore = score;
        bestIdx = idx;
      }
    });

    return bestIdx;
  } catch (error) {
    console.error("Failed to fuzzy match option:", error);
    return -1;
  }
}

/** Assigns a stored base64 PDF resume to a file input using DataTransfer. */
export function assignResumeFile(
  fileInput: HTMLInputElement,
  resume: StoredResume | null
): boolean {
  try {
    if (!resume || !resume.base64Data) {
      return false;
    }
    if (fileInput.files && fileInput.files.length > 0) {
      return false;
    }
    const bytes = base64ToUint8Array(resume.base64Data);
    const file = new File([new Uint8Array(bytes)], resume.fileName || "resume.pdf", {
      type: "application/pdf"
    });
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.files = dt.files;
    dispatchFieldEvents(fileInput);
    return true;
  } catch (error) {
    console.error("Failed to assign resume file:", error);
    return false;
  }
}

/** Previews which fields will be filled without mutating the DOM (for Review-before-fill mode). */
export function previewAutofillFields(
  doc: Document,
  profile: Profile,
  resume: StoredResume | null,
  adapter: SiteAdapter
): AutofillResult {
  const previewItems: AutofillPreviewItem[] = [];
  const skippedFields: string[] = [];

  try {
    const root = adapter.getFormRoot(doc);
    const textControls = Array.from(
      root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input:not([type='hidden']):not([type='submit']):not([type='button']):not([type='reset']):not([type='file']):not([type='radio']):not([type='checkbox']), textarea"
      )
    );

    for (const control of textControls) {
      if (control.disabled || control.readOnly || control.value.trim().length > 0) {
        continue;
      }
      const descriptor = detectFieldDescriptor(control, doc, adapter);
      const match = matchProfileField(descriptor, profile);
      if (match) {
        previewItems.push({ label: match.label, value: match.value });
      } else {
        skippedFields.push(descriptor.slice(0, 40) || "unmatched-input");
      }
    }

    const selects = Array.from(root.querySelectorAll<HTMLSelectElement>("select"));
    for (const select of selects) {
      if (select.disabled || (select.selectedIndex > 0 && select.value.trim().length > 0)) {
        continue;
      }
      const descriptor = detectFieldDescriptor(select, doc, adapter);
      const match = matchProfileField(descriptor, profile);
      const optionLabels = Array.from(select.options).map(
        (opt) => opt.textContent?.trim() || opt.value
      );
      const matchedIdx = match ? fuzzyMatchOption(match.value, optionLabels) : -1;
      if (match && matchedIdx >= 0) {
        previewItems.push({ label: match.label, value: optionLabels[matchedIdx] });
      } else {
        skippedFields.push(descriptor.slice(0, 40) || "unmatched-select");
      }
    }

    const radios = Array.from(root.querySelectorAll<HTMLInputElement>("input[type='radio']"));
    const radioGroups = new Map<string, HTMLInputElement[]>();
    radios.forEach((radio, idx) => {
      const groupName = radio.name || `radio-group-${idx}`;
      const list = radioGroups.get(groupName) ?? [];
      list.push(radio);
      radioGroups.set(groupName, list);
    });
    for (const [, group] of radioGroups) {
      if (group.some((r) => r.checked)) {
        continue;
      }
      const descriptor = detectFieldDescriptor(group[0], doc, adapter);
      const match = matchProfileField(descriptor, profile);
      const labels = group.map((r) => {
        const label = findLabelForElement(doc, r) ?? r.closest("label");
        return label?.textContent?.trim() || r.value;
      });
      const matchedIdx = match ? fuzzyMatchOption(match.value, labels) : -1;
      if (match && matchedIdx >= 0) {
        previewItems.push({ label: match.label, value: labels[matchedIdx] });
      } else {
        skippedFields.push(descriptor.slice(0, 40) || "unmatched-radio");
      }
    }

    const checkboxes = Array.from(
      root.querySelectorAll<HTMLInputElement>("input[type='checkbox']")
    );
    for (const checkbox of checkboxes) {
      if (checkbox.disabled || checkbox.checked) {
        continue;
      }
      const descriptor = detectFieldDescriptor(checkbox, doc, adapter);
      const match = matchProfileField(descriptor, profile);
      const truthy = match && /^(yes|true|authorized|1|agree)/i.test(match.value.trim());
      if (match && truthy) {
        previewItems.push({ label: match.label, value: "Checked" });
      }
    }

    const fileInputs = Array.from(root.querySelectorAll<HTMLInputElement>("input[type='file']"));
    for (const fileInput of fileInputs) {
      if (fileInput.disabled || (fileInput.files && fileInput.files.length > 0)) {
        continue;
      }
      const descriptor = detectFieldDescriptor(fileInput, doc, adapter);
      const isResumeInput = /resume|cv/i.test(descriptor) || fileInputs.length === 1;
      if (isResumeInput && resume) {
        previewItems.push({ label: "Resume File", value: resume.fileName });
      }
    }

    return {
      filledCount: previewItems.length,
      filledFields: previewItems.map((p) => p.label),
      skippedFields,
      platform: adapter.platform,
      previewItems
    };
  } catch (error) {
    console.error("Failed to preview autofill fields:", error);
    return {
      filledCount: 0,
      filledFields: [],
      skippedFields,
      platform: adapter.platform,
      previewItems
    };
  }
}

/** Site-agnostic autofill engine that fills forms without ever clicking Submit/Apply. */
export function runAutofillEngine(
  doc: Document,
  profile: Profile,
  resume: StoredResume | null,
  adapter: SiteAdapter
): AutofillResult {
  const filledFields: string[] = [];
  const skippedFields: string[] = [];

  try {
    const root = adapter.getFormRoot(doc);

    // 1. Text inputs & textareas
    const textControls = Array.from(
      root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input:not([type='hidden']):not([type='submit']):not([type='button']):not([type='reset']):not([type='file']):not([type='radio']):not([type='checkbox']), textarea"
      )
    );

    for (const control of textControls) {
      if (control.disabled || control.readOnly) {
        continue;
      }
      // Never overwrite a field the user already typed in.
      if (control.value.trim().length > 0) {
        continue;
      }

      const descriptor = detectFieldDescriptor(control, doc, adapter);
      const match = matchProfileField(descriptor, profile);
      if (match && setNativeValue(control, match.value)) {
        highlightElement(control, "filled");
        filledFields.push(match.label);
      } else {
        highlightElement(control, "unmatched");
        skippedFields.push(descriptor.slice(0, 40) || "unmatched-input");
      }
    }

    // 2. Select dropdowns
    const selects = Array.from(root.querySelectorAll<HTMLSelectElement>("select"));
    for (const select of selects) {
      if (select.disabled) {
        continue;
      }
      // Skip if user already chose a non-placeholder option.
      if (select.selectedIndex > 0 && select.value.trim().length > 0) {
        continue;
      }
      const descriptor = detectFieldDescriptor(select, doc, adapter);
      const match = matchProfileField(descriptor, profile);
      const optionLabels = Array.from(select.options).map(
        (opt) => opt.textContent?.trim() || opt.value
      );
      const matchedIdx = match ? fuzzyMatchOption(match.value, optionLabels) : -1;

      if (match && matchedIdx >= 0) {
        const chosenValue = select.options[matchedIdx].value;
        if (setNativeValue(select, chosenValue)) {
          highlightElement(select, "filled");
          filledFields.push(match.label);
          continue;
        }
      }
      highlightElement(select, "unmatched");
      skippedFields.push(descriptor.slice(0, 40) || "unmatched-select");
    }

    // 3. Radio button groups (grouped by name)
    const radios = Array.from(root.querySelectorAll<HTMLInputElement>("input[type='radio']"));
    const radioGroups = new Map<string, HTMLInputElement[]>();
    radios.forEach((radio, idx) => {
      const groupName = radio.name || `radio-group-${idx}`;
      const list = radioGroups.get(groupName) ?? [];
      list.push(radio);
      radioGroups.set(groupName, list);
    });

    for (const [, group] of radioGroups) {
      if (group.some((r) => r.checked)) {
        continue;
      }
      const descriptor = detectFieldDescriptor(group[0], doc, adapter);
      const match = matchProfileField(descriptor, profile);
      const labels = group.map((r) => {
        const label = findLabelForElement(doc, r) ?? r.closest("label");
        return label?.textContent?.trim() || r.value;
      });
      const matchedIdx = match ? fuzzyMatchOption(match.value, labels) : -1;

      if (match && matchedIdx >= 0) {
        const chosen = group[matchedIdx];
        chosen.checked = true;
        dispatchFieldEvents(chosen);
        highlightElement(chosen, "filled");
        filledFields.push(match.label);
      } else {
        highlightElement(group[0], "unmatched");
        skippedFields.push(descriptor.slice(0, 40) || "unmatched-radio");
      }
    }

    // 4. Checkboxes
    const checkboxes = Array.from(
      root.querySelectorAll<HTMLInputElement>("input[type='checkbox']")
    );
    for (const checkbox of checkboxes) {
      if (checkbox.disabled || checkbox.checked) {
        continue;
      }
      const descriptor = detectFieldDescriptor(checkbox, doc, adapter);
      const match = matchProfileField(descriptor, profile);
      const truthy =
        match && /^(yes|true|authorized|1|agree)/i.test(match.value.trim());
      if (match && truthy) {
        checkbox.checked = true;
        dispatchFieldEvents(checkbox);
        highlightElement(checkbox, "filled");
        filledFields.push(match.label);
      } else {
        highlightElement(checkbox, "unmatched");
        skippedFields.push(descriptor.slice(0, 40) || "unmatched-checkbox");
      }
    }

    // 5. File inputs (Resume upload via DataTransfer)
    const fileInputs = Array.from(root.querySelectorAll<HTMLInputElement>("input[type='file']"));
    for (const fileInput of fileInputs) {
      if (fileInput.disabled) {
        continue;
      }
      if (fileInput.files && fileInput.files.length > 0) {
        continue;
      }
      const descriptor = detectFieldDescriptor(fileInput, doc, adapter);
      const isResumeInput = /resume|cv/i.test(descriptor) || fileInputs.length === 1;
      if (isResumeInput && assignResumeFile(fileInput, resume)) {
        highlightElement(fileInput, "filled");
        filledFields.push("Resume File");
      } else {
        highlightElement(fileInput, "unmatched");
        skippedFields.push(descriptor.slice(0, 40) || "unmatched-file");
      }
    }

    return {
      filledCount: filledFields.length,
      filledFields,
      skippedFields,
      platform: adapter.platform
    };
  } catch (error) {
    console.error("Autofill engine error:", error);
    return {
      filledCount: filledFields.length,
      filledFields,
      skippedFields,
      platform: adapter.platform
    };
  }
}
