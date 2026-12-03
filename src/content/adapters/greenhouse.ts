import type { SiteAdapter } from "../autofillEngine";

/** Site adapter for Greenhouse application boards. */
export const greenhouseAdapter: SiteAdapter = {
  platform: "greenhouse",
  getFormRoot: (doc: Document): ParentNode => {
    try {
      return doc.querySelector("#application_form, form#application, form") ?? doc.body;
    } catch (error) {
      console.error("Greenhouse adapter root error:", error);
      return doc.body;
    }
  },
  getExtraDescriptor: (element: HTMLElement): string => {
    try {
      return element.closest(".field")?.querySelector("label")?.textContent ?? "";
    } catch (error) {
      console.error("Greenhouse descriptor error:", error);
      return "";
    }
  }
};
