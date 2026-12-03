import type { SupportedPlatform } from "../../types";
import { wellfoundAdapter } from "./wellfound";
import { greenhouseAdapter } from "./greenhouse";
import { leverAdapter } from "./lever";
import { ashbyAdapter } from "./ashby";
import { fillWithFallback, genericAdapter, type SiteJobAdapter } from "./base";

const ALL_ADAPTERS: SiteJobAdapter[] = [
  greenhouseAdapter,
  leverAdapter,
  ashbyAdapter,
  wellfoundAdapter
];

/** Returns the matching SiteJobAdapter by platform or DOM/URL detection. */
export function getSiteAdapter(
  platform: SupportedPlatform,
  url = "",
  doc?: Document
): SiteJobAdapter {
  try {
    const byPlatform = ALL_ADAPTERS.find((a) => a.platform === platform);
    if (byPlatform) {
      return byPlatform;
    }
    if (doc) {
      const detected = ALL_ADAPTERS.find((a) => a.detect(url, doc));
      if (detected) {
        return detected;
      }
    }
    return {
      ...genericAdapter,
      detect: () => false,
      fill: (d, profile, resume) => fillWithFallback(d, profile, resume, genericAdapter),
      extractJob: () => null
    };
  } catch (error) {
    console.error("Failed to resolve site adapter:", error);
    return {
      ...genericAdapter,
      detect: () => false,
      fill: (d, profile, resume) => fillWithFallback(d, profile, resume, genericAdapter),
      extractJob: () => null
    };
  }
}

export { greenhouseAdapter, leverAdapter, ashbyAdapter, wellfoundAdapter };
export type { SiteJobAdapter };
