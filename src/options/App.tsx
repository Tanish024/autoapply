import { useEffect, useState } from "react";
import type { SearchFilters, UserProfile } from "../types";
import {
  DEFAULT_FILTERS,
  DEFAULT_PROFILE,
  getApiKey,
  getSearchFilters,
  getUserProfile,
  saveApiKey,
  saveSearchFilters,
  saveUserProfile
} from "../lib/storage";

/** ApplyPilot Options page for API key, user profile, resume, and Wellfound filters. */
export function App() {
  const [apiKey, setApiKey] = useState<string>("");
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [savedMessage, setSavedMessage] = useState<string>("");

  useEffect(() => {
    /** Loads persisted settings from chrome.storage.local on mount. */
    async function loadSettings(): Promise<void> {
      try {
        const [storedKey, storedProfile, storedFilters] = await Promise.all([
          getApiKey(),
          getUserProfile(),
          getSearchFilters()
        ]);
        setApiKey(storedKey);
        setProfile(storedProfile);
        setFilters(storedFilters);
      } catch (error) {
        console.error("Failed to load options:", error);
      }
    }
    void loadSettings();
  }, []);

  /** Persists API key, user profile, and Wellfound filters to chrome.storage.local. */
  async function handleSave(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    try {
      await Promise.all([
        saveApiKey(apiKey),
        saveUserProfile(profile),
        saveSearchFilters(filters)
      ]);
      setSavedMessage("Saved locally to chrome.storage.local.");
    } catch (error) {
      console.error("Failed to save options:", error);
      setSavedMessage("Failed to save settings.");
    }
  }

  return (
    <div className="page">
      <h1>ApplyPilot Settings</h1>
      <form onSubmit={(e) => void handleSave(e)}>
        <div className="section">
          <h2>Claude API Key (Stored Locally Only)</h2>
          <div className="field">
            <label htmlFor="apiKey">Anthropic Claude API Key</label>
            <input
              id="apiKey"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-ant-..."
            />
          </div>
        </div>

        <div className="section">
          <h2>Candidate Profile & Resume</h2>
          <div className="field">
            <label htmlFor="fullName">Full Name</label>
            <input
              id="fullName"
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={profile.email}
              onChange={(e) => setProfile({ ...profile, email: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="phone">Phone</label>
            <input
              id="phone"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="location">Location</label>
            <input
              id="location"
              value={profile.location}
              onChange={(e) => setProfile({ ...profile, location: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="portfolioUrl">Portfolio / Website URL</label>
            <input
              id="portfolioUrl"
              value={profile.portfolioUrl}
              onChange={(e) => setProfile({ ...profile, portfolioUrl: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="githubUrl">GitHub URL</label>
            <input
              id="githubUrl"
              value={profile.githubUrl}
              onChange={(e) => setProfile({ ...profile, githubUrl: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="workAuth">Work Authorization</label>
            <input
              id="workAuth"
              value={profile.workAuthorization}
              onChange={(e) => setProfile({ ...profile, workAuthorization: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="resumeText">Resume Text (used for AI job scoring)</label>
            <textarea
              id="resumeText"
              rows={8}
              value={profile.resumeText}
              onChange={(e) => setProfile({ ...profile, resumeText: e.target.value })}
              placeholder="Paste your plain-text resume here..."
            />
          </div>
        </div>

        <div className="section">
          <h2>Wellfound Search Filters</h2>
          <div className="field">
            <label htmlFor="role">Target Role</label>
            <input
              id="role"
              value={filters.role}
              onChange={(e) => setFilters({ ...filters, role: e.target.value })}
              placeholder="e.g. Frontend Engineer"
            />
          </div>
          <div className="field">
            <label htmlFor="filterLocation">Target Location</label>
            <input
              id="filterLocation"
              value={filters.location}
              onChange={(e) => setFilters({ ...filters, location: e.target.value })}
              placeholder="e.g. San Francisco"
            />
          </div>
          <div className="field">
            <label htmlFor="minSalary">Minimum Salary</label>
            <input
              id="minSalary"
              value={filters.minSalary}
              onChange={(e) => setFilters({ ...filters, minSalary: e.target.value })}
              placeholder="e.g. 120000"
            />
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={filters.remoteOnly}
              onChange={(e) => setFilters({ ...filters, remoteOnly: e.target.checked })}
            />
            Remote only
          </label>
        </div>

        <button className="btn" type="submit">
          Save Settings
        </button>
        {savedMessage && <span className="status-msg">{savedMessage}</span>}
      </form>
    </div>
  );
}
