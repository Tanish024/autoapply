import type { SiteAdapter } from "../autofillEngine";

/** Site adapter for Ashby application forms. */
export const ashbyAdapter: SiteAdapter = {
  platform: "ashby",
  getFormRoot: (doc: Document): ParentNode => {
    try {
      return doc.querySelector("form[class*='ashby'], main form, form") ?? doc.body;
    } catch (error) {
      console.error("Ashby adapter root error:", error);
      return doc.body;
    }
  },
  getExtraDescriptor: (element: HTMLElement): string => {
    try {
      return (
        element.closest("[class*='fieldEntry']")?.querySelector("label, span")
          ?.textContent ?? ""
      );
    } catch (error) {
      console.error("Ashby descriptor error:", error);
      return "";
    }
  }
};
