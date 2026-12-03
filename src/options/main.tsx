import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "../lib/styles.css";

/** Mounts the ApplyPilot options React application. */
function mountOptions(): void {
  try {
    const rootEl = document.getElementById("root");
    if (!rootEl) {
      throw new Error("Options root element not found.");
    }
    createRoot(rootEl).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  } catch (error) {
    console.error("Failed to mount options:", error);
  }
}

mountOptions();
