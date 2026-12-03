import { describe, expect, it } from "vitest";
import { detectPlatform, getPlatformLabel } from "../src/lib/platform";

describe("platform detection", () => {
  it("detects supported job platforms", () => {
    expect(detectPlatform("https://wellfound.com/jobs")).toBe("wellfound");
    expect(detectPlatform("https://boards.greenhouse.io/acme/jobs/123")).toBe("greenhouse");
    expect(detectPlatform("https://job-boards.greenhouse.io/acme/jobs/123")).toBe("greenhouse");
    expect(detectPlatform("https://jobs.lever.co/acme/abc")).toBe("lever");
    expect(detectPlatform("https://jobs.ashbyhq.com/acme/abc")).toBe("ashby");
  });

  it("rejects LinkedIn and unsupported domains", () => {
    expect(detectPlatform("https://www.linkedin.com/jobs/view/123")).toBe("unsupported");
    expect(detectPlatform("https://example.com")).toBe("unsupported");
    expect(detectPlatform("not-a-url")).toBe("unsupported");
  });

  it("returns readable platform labels", () => {
    expect(getPlatformLabel("wellfound")).toBe("Wellfound");
    expect(getPlatformLabel("unsupported")).toBe("Unsupported Page");
  });
});
