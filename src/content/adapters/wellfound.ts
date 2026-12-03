import type { SiteAdapter } from "../autofillEngine";

/** Site adapter for Wellfound application modals/forms. */
export const wellfoundAdapter: SiteAdapter = {
  platform: "wellfound",
  getFormRoot: (doc: Document): ParentNode => {
    try {
      return (
        doc.querySelector("[data-test='JobApplicationModal'], form") ?? doc.body
      );
    } catch (error) {
      console.error("Wellfound adapter root error:", error);
      return doc.body;
    }
  }
};
