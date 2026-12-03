import type { AutofillResult, SupportedPlatform, UserProfile } from "../types";

interface FieldRule {
  key: keyof UserProfile;
  label: string;
  patterns: RegExp[];
}

const FIELD_RULES: FieldRule[] = [
  { key: "fullName", label: "Full Name", patterns: [/full[\s_-]*name/i, /^name$/i, /applicant[\s_-]*name/i] },
  { key: "email", label: "Email", patterns: [/e-?mail/i] },
  { key: "phone", label: "Phone", patterns: [/phone/i, /mobile/i, /tel/i] },
  { key: "location", label: "Location", patterns: [/location/i, /city/i, /address/i] },
  { key: "portfolioUrl", label: "Portfolio / Website", patterns: [/portfolio/i, /website/i, /personal[\s_-]*url/i] },
  { key: "githubUrl", label: "GitHub", patterns: [/github/i] },
  { key: "workAuthorization", label: "Work Authorization", patterns: [/authoriz/i, /sponsor/i, /visa/i] }
];

/** Sets an input or textarea value and dispatches React/DOM change events. */
export function setNativeInputValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string
): boolean {
  try {
    const prototype =
      element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    if (descriptor?.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  } catch (error) {
    console.error("Failed to set native input value:", error);
    return false;
  }
}

/** Collects a searchable descriptor string for a form input element. */
export function getFieldDescriptor(element: HTMLInputElement | HTMLTextAreaElement, root: Document): string {
  try {
    const id = element.id;
    const escapedId =
      typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(id) : id;
    const labelEl = id ? root.querySelector(`label[for="${escapedId}"]`) : null;
    const parentLabel = element.closest("label");
    return [
      element.name,
      element.id,
      element.placeholder,
      element.getAttribute("aria-label") ?? "",
      labelEl?.textContent ?? "",
      parentLabel?.textContent ?? ""
    ]
      .join(" ")
      .trim();
  } catch (error) {
    console.error("Failed to read field descriptor:", error);
    return element.name || element.id || "";
  }
}

/** Autofills matching form fields on the current page without ever clicking Submit/Apply. */
export function autofillFormFields(
  root: Document,
  profile: UserProfile,
  platform: SupportedPlatform
): AutofillResult {
  const filledFields: string[] = [];
  const skippedFields: string[] = [];

  try {
    const inputs = Array.from(
      root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input:not([type='hidden']):not([type='submit']):not([type='button']):not([type='file']), textarea"
      )
    );

    for (const input of inputs) {
      if (input.disabled || input.readOnly) {
        continue;
      }

      const descriptor = getFieldDescriptor(input, root);
      if (!descriptor) {
        continue;
      }

      // Never touch submit/apply buttons or already filled fields.
      if (input.value.trim().length > 0) {
        continue;
      }

      let matched = false;
      for (const rule of FIELD_RULES) {
        const value = profile[rule.key]?.trim();
        if (!value) {
          continue;
        }
        if (rule.patterns.some((pattern) => pattern.test(descriptor))) {
          if (setNativeInputValue(input, value)) {
            filledFields.push(rule.label);
            matched = true;
            break;
          }
        }
      }

      if (!matched) {
        skippedFields.push(descriptor.slice(0, 40));
      }
    }

    return {
      filledCount: filledFields.length,
      filledFields,
      skippedFields,
      platform
    };
  } catch (error) {
    console.error("Failed to autofill form fields:", error);
    return {
      filledCount: filledFields.length,
      filledFields,
      skippedFields,
      platform
    };
  }
}
