import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "../lib/styles.css";

/** Mounts the ApplyPilot tracker React application. */
function mountTracker(): void {
  try {
    const rootEl = document.getElementById("root");
    if (!rootEl) {
      throw new Error("Tracker root element not found.");
    }
    createRoot(rootEl).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  } catch (error) {
    console.error("Failed to mount tracker:", error);
  }
}

mountTracker();
