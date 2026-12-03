import { useEffect, useState } from "react";
import type { ApplicationStatus, TrackedApplication } from "../types";
import { getPlatformLabel } from "../lib/platform";
import {
  deleteTrackedApplication,
  getTrackedApplications,
  upsertTrackedApplication
} from "../lib/storage";

const STATUS_OPTIONS: ApplicationStatus[] = [
  "Saved",
  "Filled",
  "Applied",
  "Interview",
  "Rejected"
];

/** ApplyPilot local Application Tracker page. */
export function App() {
  const [applications, setApplications] = useState<TrackedApplication[]>([]);

  useEffect(() => {
    /** Loads tracked applications from chrome.storage.local on mount. */
    async function loadApplications(): Promise<void> {
      try {
        const items = await getTrackedApplications();
        setApplications(items);
      } catch (error) {
        console.error("Failed to load tracked applications:", error);
      }
    }
    void loadApplications();
  }, []);

  /** Updates the status of a tracked application. */
  async function handleStatusChange(
    app: TrackedApplication,
    status: ApplicationStatus
  ): Promise<void> {
    try {
      const updated = await upsertTrackedApplication({ ...app, status });
      setApplications(updated);
    } catch (error) {
      console.error("Failed to update status:", error);
    }
  }

  /** Deletes a tracked application by ID. */
  async function handleDelete(id: string): Promise<void> {
    try {
      const updated = await deleteTrackedApplication(id);
      setApplications(updated);
    } catch (error) {
      console.error("Failed to delete application:", error);
    }
  }

  return (
    <div className="page">
      <h1>Application Tracker</h1>
      {applications.length === 0 ? (
        <p>No saved applications yet. Use &ldquo;Save to Tracker&rdquo; in the popup.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Role</th>
              <th>Company</th>
              <th>Platform</th>
              <th>Score</th>
              <th>Status</th>
              <th>Saved</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {applications.map((app) => (
              <tr key={app.id}>
                <td>
                  <a href={app.url} target="_blank" rel="noreferrer">
                    {app.title}
                  </a>
                </td>
                <td>{app.company}</td>
                <td>{getPlatformLabel(app.platform)}</td>
                <td>{app.score !== undefined ? `${app.score}%` : "—"}</td>
                <td>
                  <select
                    value={app.status}
                    onChange={(e) =>
                      void handleStatusChange(app, e.target.value as ApplicationStatus)
                    }
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </td>
                <td>{new Date(app.savedAt).toLocaleDateString()}</td>
                <td>
                  <button
                    className="btn secondary"
                    onClick={() => void handleDelete(app.id)}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
