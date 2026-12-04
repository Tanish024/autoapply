import { useEffect, useMemo, useState } from "react";
import type { ApplicationStatus, TrackedApplication } from "../types";
import { getPlatformLabel } from "../lib/platform";
import {
  deleteTrackedApplication,
  exportApplicationsToCsv,
  getAppSettings,
  getTrackedApplications,
  upsertTrackedApplication
} from "../lib/storage";

const STATUS_OPTIONS: ApplicationStatus[] = [
  "Saved",
  "Applied",
  "Interview",
  "Rejected",
  "Offer"
];

/** ApplyPilot local Application Tracker page with search, filter, inline edit, and CSV export. */
export function App() {
  const [applications, setApplications] = useState<TrackedApplication[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    /** Loads tracked applications and theme setting from chrome.storage.local on mount. */
    async function loadApplications(): Promise<void> {
      try {
        const [items, settings] = await Promise.all([
          getTrackedApplications(),
          getAppSettings()
        ]);
        setApplications(items);
        document.documentElement.dataset.theme = settings.theme;
      } catch (error) {
        console.error("Failed to load tracked applications:", error);
      } finally {
        setLoading(false);
      }
    }
    void loadApplications();
  }, []);

  /** Filters tracked applications by search query and status filter. */
  const filteredApplications = useMemo(() => {
    try {
      const q = searchQuery.trim().toLowerCase();
      return applications.filter((app) => {
        if (statusFilter !== "All" && app.status !== statusFilter) {
          return false;
        }
        if (!q) {
          return true;
        }
        return (
          app.title.toLowerCase().includes(q) ||
          app.company.toLowerCase().includes(q) ||
          app.platform.toLowerCase().includes(q) ||
          (app.resumeUsed ?? "").toLowerCase().includes(q)
        );
      });
    } catch (error) {
      console.error("Failed to filter applications:", error);
      return applications;
    }
  }, [applications, searchQuery, statusFilter]);

  /** Updates the status of a tracked application inline. */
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

  /** Exports the currently filtered applications as a downloadable CSV file. */
  function handleExportCsv(): void {
    try {
      const csv = exportApplicationsToCsv(filteredApplications);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "applypilot-applications.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Failed to export CSV:", error);
    }
  }

  return (
    <div className="page">
      <div className="row-between">
        <h1>Application Tracker</h1>
        <button
          type="button"
          className="btn secondary"
          onClick={handleExportCsv}
          disabled={filteredApplications.length === 0}
        >
          Export to CSV
        </button>
      </div>

      <div className="grid-2" style={{ marginBottom: "16px" }}>
        <div className="field">
          <label htmlFor="trackerSearch">Search</label>
          <input
            id="trackerSearch"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search company, role, site, resume..."
          />
        </div>
        <div className="field">
          <label htmlFor="trackerStatusFilter">Status Filter</label>
          <select
            id="trackerStatusFilter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="All">All</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="empty-state">Loading applications...</div>
      ) : filteredApplications.length === 0 ? (
        <div className="empty-state">
          No matching applications found. Save a job from the ApplyPilot popup to track it here.
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Role</th>
              <th>Company</th>
              <th>Site</th>
              <th>Resume Used</th>
              <th>Score</th>
              <th>Status</th>
              <th>Date</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredApplications.map((app) => (
              <tr key={app.id}>
                <td>
                  <a href={app.url} target="_blank" rel="noreferrer">
                    {app.title}
                  </a>
                </td>
                <td>{app.company}</td>
                <td>{getPlatformLabel(app.platform)}</td>
                <td>{app.resumeUsed || "—"}</td>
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
                    Delete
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
