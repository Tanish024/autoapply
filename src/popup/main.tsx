import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./popup.css";

/** Mounts the ApplyPilot popup React application. */
function mountPopup(): void {
  try {
    const rootEl = document.getElementById("root");
    if (!rootEl) {
      throw new Error("Popup root element not found.");
    }
    createRoot(rootEl).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  } catch (error) {
    console.error("Failed to mount popup:", error);
  }
}

mountPopup();
