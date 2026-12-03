// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { autofillFormFields } from "../src/lib/formFiller";
import { DEFAULT_PROFILE } from "../src/lib/storage";
import type { Profile } from "../src/types";

const SAMPLE_PROFILE: Profile = {
  ...DEFAULT_PROFILE,
  fullName: "Ada Lovelace",
  email: "ada@example.com",
  phone: "555-0100",
  location: "London",
  links: {
    portfolioUrl: "https://ada.dev",
    githubUrl: "https://github.com/ada",
    otherUrls: []
  },
  workAuthorization: "Authorized to work",
  resumeText: "TypeScript, React"
};

describe("autofillFormFields", () => {
  it("fills matching fields and never clicks submit", () => {
    document.body.innerHTML = `
      <form id="app-form">
        <label for="name">Full Name</label>
        <input id="name" name="name" type="text" />
        <label for="email">Email</label>
        <input id="email" name="email" type="email" />
        <input id="github" placeholder="GitHub URL" type="url" />
        <button id="submit-btn" type="submit">Submit Application</button>
      </form>
    `;

    let submitted = false;
    document.getElementById("app-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      submitted = true;
    });

    const result = autofillFormFields(document, SAMPLE_PROFILE, "greenhouse");

    expect(result.filledCount).toBe(3);
    expect((document.getElementById("name") as HTMLInputElement).value).toBe("Ada Lovelace");
    expect((document.getElementById("email") as HTMLInputElement).value).toBe("ada@example.com");
    expect((document.getElementById("github") as HTMLInputElement).value).toBe("https://github.com/ada");
    expect(submitted).toBe(false);
  });
});
