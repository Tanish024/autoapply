import type { SupportedPlatform } from "../types";

/** Detects which supported job platform a URL belongs to (never supports LinkedIn). */
export function detectPlatform(url: string): SupportedPlatform {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    if (host === "wellfound.com" || host.endsWith(".wellfound.com")) {
      return "wellfound";
    }
    if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") {
      return "greenhouse";
    }
    if (host === "jobs.lever.co") {
      return "lever";
    }
    if (host === "jobs.ashbyhq.com") {
      return "ashby";
    }
    return "unsupported";
  } catch (error) {
    console.error("Failed to parse URL for platform detection:", error);
    return "unsupported";
  }
}

/** Returns a human-readable label for a supported platform. */
export function getPlatformLabel(platform: SupportedPlatform): string {
  try {
    const labels: Record<SupportedPlatform, string> = {
      wellfound: "Wellfound",
      greenhouse: "Greenhouse",
      lever: "Lever",
      ashby: "Ashby",
      unsupported: "Unsupported Page"
    };
    return labels[platform];
  } catch (error) {
    console.error("Failed to resolve platform label:", error);
    return "Unsupported Page";
  }
}
