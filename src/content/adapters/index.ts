import type { SupportedPlatform } from "../../types";
import type { SiteAdapter } from "../autofillEngine";
import { wellfoundAdapter } from "./wellfound";
import { greenhouseAdapter } from "./greenhouse";
import { leverAdapter } from "./lever";
import { ashbyAdapter } from "./ashby";

/** Returns the SiteAdapter for a given supported platform. */
export function getSiteAdapter(platform: SupportedPlatform): SiteAdapter {
  try {
    const adapters: Record<SupportedPlatform, SiteAdapter> = {
      wellfound: wellfoundAdapter,
      greenhouse: greenhouseAdapter,
      lever: leverAdapter,
      ashby: ashbyAdapter,
      unsupported: {
        platform: "unsupported",
        getFormRoot: (doc: Document) => doc.body
      }
    };
    return adapters[platform];
  } catch (error) {
    console.error("Failed to resolve site adapter:", error);
    return {
      platform: "unsupported",
      getFormRoot: (doc: Document) => doc.body
    };
  }
}
