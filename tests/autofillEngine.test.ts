// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { runAutofillEngine } from "../src/content/autofillEngine";
import { getSiteAdapter } from "../src/content/adapters";
import { DEFAULT_PROFILE } from "../src/lib/storage";
import type { Profile, StoredResume } from "../src/types";

const PROFILE: Profile = {
  ...DEFAULT_PROFILE,
  fullName: "Ada Lovelace",
  email: "ada@example.com",
  phone: "555-0199",
  location: "San Francisco",
  links: {
    portfolioUrl: "https://ada.dev",
    githubUrl: "https://github.com/ada",
    otherUrls: []
  },
  workAuthorization: "Yes",
  noticePeriod: "2 weeks",
  expectedSalary: "150000",
  eeo: {
    gender: "Decline to answer",
    ethnicity: "Decline to answer",
    veteranStatus: "Decline to answer",
    disabilityStatus: "Decline to answer"
  }
};

const RESUME: StoredResume = {
  id: "res-1",
  label: "Full Stack",
  fileName: "ada-resume.pdf",
  base64Data: btoa("%PDF-1.4 sample"),
  extractedText: "Ada Lovelace",
  isDefault: true,
  uploadedAt: "2026-12-03T00:00:00Z"
};

describe("runAutofillEngine", () => {
  it("fills inputs, selects, radios, checkboxes, and resume file without overwriting existing values", () => {
    // jsdom does not implement DataTransfer globally; provide a minimal spec-compatible shim for tests.
    if (typeof globalThis.DataTransfer === "undefined") {
      class MockDataTransfer {
        private fileList: File[] = [];
        items = {
          add: (file: File) => {
            this.fileList.push(file);
          }
        };
        get files(): FileList {
          const list = Object.assign([...this.fileList], {
            item: (i: number) => this.fileList[i] ?? null
          });
          if (typeof FileList !== "undefined") {
            Object.setPrototypeOf(list, FileList.prototype);
          }
          return list as unknown as FileList;
        }
      }
      (globalThis as unknown as { DataTransfer: unknown }).DataTransfer = MockDataTransfer;
    }

    document.body.innerHTML = `
      <form id="application_form">
        <div class="field">
          <label for="first_name">First Name</label>
          <input id="first_name" type="text" value="UserTypedName" />
        </div>
        <div class="field">
          <label for="last_name">Last Name</label>
          <input id="last_name" type="text" />
        </div>
        <div class="field">
          <label for="email">Email</label>
          <input id="email" type="email" />
        </div>
        <div class="field">
          <label for="hear">How did you hear about us?</label>
          <select id="hear">
            <option value="">Select...</option>
            <option value="referral">Employee Referral</option>
            <option value="board">Online Job Board</option>
          </select>
        </div>
        <fieldset>
          <legend>Are you authorized to work?</legend>
          <label><input type="radio" name="auth_radio" value="yes" /> Yes</label>
          <label><input type="radio" name="auth_radio" value="no" /> No</label>
        </fieldset>
        <div class="field">
          <label for="consent">I am authorized to work</label>
          <input id="consent" type="checkbox" />
        </div>
        <div class="field">
          <label for="resume_upload">Resume / CV</label>
          <input id="resume_upload" type="file" />
        </div>
        <div class="field">
          <label for="custom_q">Favorite book?</label>
          <textarea id="custom_q"></textarea>
        </div>
      </form>
    `;

    const fileInputEl = document.getElementById("resume_upload") as HTMLInputElement;
    let assignedFiles: FileList | null = null;
    Object.defineProperty(fileInputEl, "files", {
      configurable: true,
      get: () => assignedFiles,
      set: (value: FileList) => {
        assignedFiles = value;
      }
    });

    const events: string[] = [];
    const lastNameEl = document.getElementById("last_name") as HTMLInputElement;
    lastNameEl.addEventListener("input", () => events.push("input"));
    lastNameEl.addEventListener("change", () => events.push("change"));
    lastNameEl.addEventListener("blur", () => events.push("blur"));

    const result = runAutofillEngine(document, PROFILE, RESUME, getSiteAdapter("greenhouse"));

    // UserTypedName must NOT be overwritten
    expect((document.getElementById("first_name") as HTMLInputElement).value).toBe("UserTypedName");

    // Filled fields & events
    expect(lastNameEl.value).toBe("Lovelace");
    expect(events).toEqual(["input", "change", "blur"]);
    expect(lastNameEl.getAttribute("data-applypilot-status")).toBe("filled");

    expect((document.getElementById("email") as HTMLInputElement).value).toBe("ada@example.com");
    expect((document.getElementById("hear") as HTMLSelectElement).value).toBe("board");

    const yesRadio = document.querySelector<HTMLInputElement>("input[name='auth_radio'][value='yes']");
    expect(yesRadio?.checked).toBe(true);

    expect((document.getElementById("consent") as HTMLInputElement).checked).toBe(true);

    const fileInput = document.getElementById("resume_upload") as HTMLInputElement;
    expect(fileInput.files?.length).toBe(1);
    expect(fileInput.files?.[0].name).toBe("ada-resume.pdf");

    // Unmatched field highlighted yellow and counted in skippedFields
    const customQ = document.getElementById("custom_q") as HTMLTextAreaElement;
    expect(customQ.getAttribute("data-applypilot-status")).toBe("unmatched");
    expect(result.filledCount).toBe(6);
    expect(result.skippedFields.length).toBe(1);
  });
});
