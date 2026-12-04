// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  exportApplicationsToCsv,
  findDuplicateApplication
} from "../src/lib/storage";
import {
  isSubmissionConfirmationPage,
  showMarkAsAppliedBanner
} from "../src/content/submissionDetector";
import type { TrackedApplication } from "../src/types";

const SAMPLE_APPS: TrackedApplication[] = [
  {
    id: "app-1",
    title: "Frontend Engineer, Core",
    company: 'Acme "AI"',
    url: "https://boards.greenhouse.io/acme/jobs/123",
    platform: "greenhouse",
    resumeUsed: "Full Stack",
    score: 88,
    status: "Applied",
    savedAt: "2026-12-01T10:00:00.000Z"
  },
  {
    id: "app-2",
    title: "Backend Engineer",
    company: "Nimbus",
    url: "https://jobs.lever.co/nimbus/456",
    platform: "lever",
    resumeUsed: "Backend",
    score: 74,
    status: "Interview",
    savedAt: "2026-12-02T12:00:00.000Z"
  }
];

describe("application tracker helpers", () => {
  it("detects duplicates by normalized URL or company+role", () => {
    const byUrl = findDuplicateApplication(SAMPLE_APPS, {
      company: "Different Name",
      title: "Different Title",
      url: "https://boards.greenhouse.io/acme/jobs/123?gh_src=xyz"
    });
    expect(byUrl?.id).toBe("app-1");

    const byCompanyRole = findDuplicateApplication(SAMPLE_APPS, {
      company: "nimbus",
      title: "backend engineer",
      url: "https://wellfound.com/jobs/999"
    });
    expect(byCompanyRole?.id).toBe("app-2");

    const noDup = findDuplicateApplication(SAMPLE_APPS, {
      company: "Orbit",
      title: "Product Engineer",
      url: "https://jobs.ashbyhq.com/orbit/1"
    });
    expect(noDup).toBeNull();
  });

  it("exports applications to RFC-4180 escaped CSV", () => {
    const csv = exportApplicationsToCsv(SAMPLE_APPS);
    const lines = csv.split("\n");
    expect(lines[0]).toBe("Company,Role,URL,Site,Date,Resume Used,Match Score,Status");
    expect(lines[1]).toContain('"Acme ""AI"""');
    expect(lines[1]).toContain('"Frontend Engineer, Core"');
    expect(lines[1]).toContain("Full Stack,88,Applied");
    expect(lines[2]).toContain("Nimbus,Backend Engineer");
  });

  it("detects confirmation page and logs only after user confirms banner", async () => {
    document.body.innerHTML = `<main><h1>Thank you for applying!</h1><p>Your application has been submitted.</p></main>`;
    expect(
      isSubmissionConfirmationPage(document, "https://boards.greenhouse.io/acme/jobs/123")
    ).toBe(true);

    const sendMessageMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, data: SAMPLE_APPS[0] })
      .mockResolvedValueOnce({ ok: true, data: SAMPLE_APPS });
    (globalThis as unknown as { chrome: unknown }).chrome = {
      runtime: { sendMessage: sendMessageMock }
    };

    await showMarkAsAppliedBanner(document, {
      title: "Frontend Engineer, Core",
      company: 'Acme "AI"',
      url: "https://boards.greenhouse.io/acme/jobs/123",
      platform: "greenhouse",
      resumeUsed: "Full Stack",
      score: 88
    });

    const banner = document.getElementById("applypilot-submission-banner");
    expect(banner?.textContent).toContain("Mark as applied?");
    expect(banner?.textContent).toContain("You already applied on");

    // Not logged before user clicks Confirm
    expect(sendMessageMock).toHaveBeenCalledTimes(1);

    const confirmBtn = document.querySelector<HTMLButtonElement>(".applypilot-confirm-applied-btn");
    confirmBtn?.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(sendMessageMock).toHaveBeenCalledTimes(2);
    expect(sendMessageMock.mock.calls[1][0].type).toBe("LOG_CONFIRMED_APPLICATION");
  });
});
