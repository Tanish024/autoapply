import type { SiteAdapter } from "../autofillEngine";

/** Site adapter for Lever application forms. */
export const leverAdapter: SiteAdapter = {
  platform: "lever",
  getFormRoot: (doc: Document): ParentNode => {
    try {
      return doc.querySelector("#application-form, form.application-form, form") ?? doc.body;
    } catch (error) {
      console.error("Lever adapter root error:", error);
      return doc.body;
    }
  },
  getExtraDescriptor: (element: HTMLElement): string => {
    try {
      return (
        element.closest(".application-question, li")?.querySelector(".application-label, label")
          ?.textContent ?? ""
      );
    } catch (error) {
      console.error("Lever descriptor error:", error);
      return "";
    }
  }
};
