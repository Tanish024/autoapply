import { useEffect, useState } from "react";
import type {
  AppSettings,
  EducationEntry,
  ExperienceEntry,
  Profile,
  ProjectEntry,
  SearchPreferences,
  StoredResume
} from "../types";
import {
  clearAllData,
  DEFAULT_APP_SETTINGS,
  DEFAULT_CLAUDE_MODEL,
  DEFAULT_DAILY_CAP,
  DEFAULT_PROFILE,
  DEFAULT_SEARCH_PREFERENCES,
  deleteResume,
  exportProfileBundle,
  getApiKey,
  getAppSettings,
  getClaudeModel,
  getDailyAiUsage,
  getDailyApplicationCap,
  getProfile,
  getResumes,
  getSearchPreferences,
  importProfileBundle,
  saveApiKey,
  saveAppSettings,
  saveClaudeModel,
  saveDailyApplicationCap,
  saveProfile,
  saveResume,
  saveSearchPreferences,
  setDefaultResume
} from "../lib/storage";
import {
  arrayBufferToBase64,
  base64ToUint8Array,
  extractTextFromPdfBytes,
  parseResumeText
} from "../lib/resumeParser";

/** Splits comma-separated input text into a trimmed string array. */
function splitCommaList(value: string): string[] {
  try {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  } catch (error) {
    console.error("Failed to split comma list:", error);
    return [];
  }
}

/** ApplyPilot Options page for Profile Vault, Resumes, SearchPreferences, and API Key. */
export function App() {
  const [apiKey, setApiKey] = useState<string>("");
  const [claudeModel, setClaudeModel] = useState<string>(DEFAULT_CLAUDE_MODEL);
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [searchPrefs, setSearchPrefs] = useState<SearchPreferences>(DEFAULT_SEARCH_PREFERENCES);
  const [resumes, setResumes] = useState<StoredResume[]>([]);
  const [dailyCap, setDailyCap] = useState<number>(DEFAULT_DAILY_CAP);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [aiCallsToday, setAiCallsToday] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [resumeLabel, setResumeLabel] = useState<string>("Full Stack");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    /** Loads API key, Profile, SearchPreferences, and Resumes from chrome.storage.local. */
    async function loadAll(): Promise<void> {
      try {
        const [key, model, prof, prefs, storedResumes, cap, settings, aiUsage] = await Promise.all([
          getApiKey(),
          getClaudeModel(),
          getProfile(),
          getSearchPreferences(),
          getResumes(),
          getDailyApplicationCap(),
          getAppSettings(),
          getDailyAiUsage()
        ]);
        setApiKey(key);
        setClaudeModel(model);
        setProfile(prof);
        setSearchPrefs(prefs);
        setResumes(storedResumes);
        setDailyCap(cap);
        setAppSettings(settings);
        setAiCallsToday(aiUsage.count);
        document.documentElement.dataset.theme = settings.theme;
      } catch (error) {
        console.error("Failed to load options:", error);
        setErrorMsg("Failed to load saved settings.");
      } finally {
        setLoading(false);
      }
    }
    void loadAll();
  }, []);

  /** Saves API key, Profile, and SearchPreferences to chrome.storage.local. */
  async function handleSaveAll(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    try {
      setErrorMsg("");
      await Promise.all([
        saveApiKey(apiKey),
        saveClaudeModel(claudeModel),
        saveProfile(profile),
        saveSearchPreferences(searchPrefs),
        saveDailyApplicationCap(dailyCap),
        saveAppSettings(appSettings)
      ]);
      document.documentElement.dataset.theme = appSettings.theme;
      setStatusMsg("All profile, safety, and search preferences saved to chrome.storage.local.");
    } catch (error) {
      console.error("Failed to save settings:", error);
      setErrorMsg("Failed to save settings.");
    }
  }

  /** Uploads a PDF resume as base64 into chrome.storage.local with a label. */
  async function handleUploadResume(): Promise<void> {
    try {
      setErrorMsg("");
      if (!selectedFile) {
        setErrorMsg("Select a PDF file first.");
        return;
      }
      const buffer = await selectedFile.arrayBuffer();
      const base64Data = arrayBufferToBase64(buffer);
      let extractedText = "";
      try {
        extractedText = await extractTextFromPdfBytes(new Uint8Array(buffer));
      } catch (parseErr) {
        console.warn("PDF text extraction warning:", parseErr);
      }

      const newResume: StoredResume = {
        id: `res-${Date.now()}`,
        label: resumeLabel.trim() || "Default",
        fileName: selectedFile.name,
        base64Data,
        extractedText,
        isDefault: resumes.length === 0,
        uploadedAt: new Date().toISOString()
      };

      const updated = await saveResume(newResume);
      setResumes(updated);
      setSelectedFile(null);
      setStatusMsg(`Uploaded "${newResume.label}" (${newResume.fileName}).`);
    } catch (error) {
      console.error("Resume upload failed:", error);
      setErrorMsg("Failed to upload PDF resume.");
    }
  }

  /** Parses a stored PDF resume with pdf.js and populates form fields for user review. */
  async function handleParseResume(resume: StoredResume): Promise<void> {
    try {
      setErrorMsg("");
      setStatusMsg(`Parsing "${resume.label}" with pdf.js...`);
      const bytes = base64ToUint8Array(resume.base64Data);
      const text = resume.extractedText || (await extractTextFromPdfBytes(bytes));
      const parsed = parseResumeText(text);

      setProfile((prev) => ({
        ...prev,
        email: parsed.email || prev.email,
        phone: parsed.phone || prev.phone,
        links: {
          portfolioUrl: parsed.portfolioUrl || prev.links.portfolioUrl,
          githubUrl: parsed.githubUrl || prev.links.githubUrl,
          otherUrls: parsed.otherUrls.length > 0 ? parsed.otherUrls : prev.links.otherUrls
        },
        skills: Array.from(new Set([...prev.skills, ...parsed.skills])),
        resumeText: parsed.rawText || prev.resumeText
      }));

      setStatusMsg(
        "Parsed resume fields into the form below. Review and edit them, then click Save All Settings."
      );
    } catch (error) {
      console.error("Failed to parse resume:", error);
      setErrorMsg("Could not parse PDF resume.");
    }
  }

  /** Sets a resume as the default resume. */
  async function handleSetDefaultResume(id: string): Promise<void> {
    try {
      const updated = await setDefaultResume(id);
      setResumes(updated);
      setStatusMsg("Default resume updated.");
    } catch (error) {
      console.error("Failed to set default resume:", error);
      setErrorMsg("Failed to set default resume.");
    }
  }

  /** Deletes a stored resume. */
  async function handleDeleteResume(id: string): Promise<void> {
    try {
      const updated = await deleteResume(id);
      setResumes(updated);
      setStatusMsg("Resume removed.");
    } catch (error) {
      console.error("Failed to delete resume:", error);
      setErrorMsg("Failed to remove resume.");
    }
  }

  /** Exports Profile and SearchPreferences as a downloadable JSON file. */
  function handleExportJson(): void {
    try {
      const json = exportProfileBundle(profile, searchPrefs);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "applypilot-profile.json";
      link.click();
      URL.revokeObjectURL(url);
      setStatusMsg("Exported profile JSON.");
    } catch (error) {
      console.error("Failed to export JSON:", error);
      setErrorMsg("Failed to export JSON.");
    }
  }

  /** Imports Profile and SearchPreferences from a user-selected JSON file. */
  async function handleImportJson(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    try {
      setErrorMsg("");
      const file = event.target.files?.[0];
      if (!file) {
        return;
      }
      const text = await file.text();
      const imported = importProfileBundle(text);
      setProfile(imported.profile);
      setSearchPrefs(imported.searchPreferences);
      setStatusMsg("Imported JSON into form. Click Save All Settings to persist.");
    } catch (error) {
      console.error("Failed to import JSON:", error);
      setErrorMsg("Invalid profile JSON file.");
    }
  }

  /** Clears all ApplyPilot data from chrome.storage.local after user confirmation. */
  async function handleClearAllData(): Promise<void> {
    try {
      if (!window.confirm("Clear ALL ApplyPilot data (profile, resumes, API key, tracker)?")) {
        return;
      }
      await clearAllData();
      setApiKey("");
      setClaudeModel(DEFAULT_CLAUDE_MODEL);
      setProfile(DEFAULT_PROFILE);
      setSearchPrefs(DEFAULT_SEARCH_PREFERENCES);
      setResumes([]);
      setDailyCap(DEFAULT_DAILY_CAP);
      setAppSettings(DEFAULT_APP_SETTINGS);
      setAiCallsToday(0);
      document.documentElement.dataset.theme = DEFAULT_APP_SETTINGS.theme;
      setErrorMsg("");
      setStatusMsg("All local ApplyPilot data cleared.");
    } catch (error) {
      console.error("Failed to clear all data:", error);
      setErrorMsg("Failed to clear all data.");
    }
  }

  /** Loads Remote-India Intern/Junior (<=1yr, $1000/mo or $50/hr) preferences into the form. */
  function handleApplyJuniorIndiaPreset(): void {
    try {
      setErrorMsg("");
      setSearchPrefs({
        roles: [
          "Full Stack Developer",
          "MERN Stack Developer",
          "Frontend Developer",
          "Backend Developer",
          "Software Engineer Intern"
        ],
        locations: ["India", "Remote"],
        remote: true,
        experienceLevel: "Internship, Entry Level, Junior",
        maxYearsExperience: 1,
        minMonthlySalaryUsd: 1000,
        minHourlyUsd: 50,
        companySize: "",
        keywordsInclude: [
          "TypeScript",
          "JavaScript",
          "React",
          "Node.js",
          "Express",
          "MongoDB",
          "Java",
          "Python",
          "Docker",
          "REST"
        ],
        keywordsExclude: [
          "Senior",
          "Staff",
          "Principal",
          "Lead",
          "US Only",
          "On-site only"
        ]
      });
      setProfile((prev) => ({
        ...prev,
        yearsOfExperience: prev.yearsOfExperience || "1"
      }));
      setStatusMsg(
        "Loaded Remote-India Intern/Junior preset ($1000/mo or $50/hr, max 1 yr). Click Save All Settings to apply."
      );
    } catch (error) {
      console.error("Failed to apply preset:", error);
      setErrorMsg("Failed to load preset.");
    }
  }

  /** Adds a blank education entry to the profile form. */
  function addEducation(): void {
    try {
      const entry: EducationEntry = {
        id: `edu-${Date.now()}`,
        school: "",
        degree: "",
        field: "",
        startYear: "",
        endYear: ""
      };
      setProfile((prev) => ({ ...prev, education: [...prev.education, entry] }));
    } catch (error) {
      console.error("Failed to add education:", error);
    }
  }

  /** Adds a blank experience entry to the profile form. */
  function addExperience(): void {
    try {
      const entry: ExperienceEntry = {
        id: `exp-${Date.now()}`,
        company: "",
        title: "",
        startDate: "",
        endDate: "",
        current: false,
        description: ""
      };
      setProfile((prev) => ({ ...prev, experience: [...prev.experience, entry] }));
    } catch (error) {
      console.error("Failed to add experience:", error);
    }
  }

  /** Adds a blank project entry to the profile form. */
  function addProject(): void {
    try {
      const entry: ProjectEntry = {
        id: `proj-${Date.now()}`,
        name: "",
        url: "",
        description: "",
        technologies: []
      };
      setProfile((prev) => ({ ...prev, projects: [...prev.projects, entry] }));
    } catch (error) {
      console.error("Failed to add project:", error);
    }
  }

  return (
    <div className="page">
      <div className="row-between">
        <h1>ApplyPilot Profile Vault &amp; Preferences</h1>
        <div className="actions-row">
          <button type="button" className="btn secondary" onClick={handleExportJson}>
            Export JSON
          </button>
          <label className="btn secondary">
            Import JSON
            <input
              type="file"
              accept="application/json"
              style={{ display: "none" }}
              onChange={(e) => void handleImportJson(e)}
            />
          </label>
        </div>
      </div>

      {loading && <div className="toast">Loading settings...</div>}
      {statusMsg && <div className="toast success">{statusMsg}</div>}
      {errorMsg && <div className="toast error">{errorMsg}</div>}

      <div className="section">
        <h2>Resume Vault (PDF stored locally as base64)</h2>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="resumeLabel">Resume Label (e.g. Backend, Full Stack)</label>
            <input
              id="resumeLabel"
              value={resumeLabel}
              onChange={(e) => setResumeLabel(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="resumeFile">PDF File</label>
            <input
              id="resumeFile"
              type="file"
              accept="application/pdf"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </div>
        <button type="button" className="btn" onClick={() => void handleUploadResume()}>
          Upload PDF Resume
        </button>

        {resumes.length > 0 && (
          <div style={{ marginTop: "14px" }}>
            {resumes.map((res) => (
              <div className="card-item row-between" key={res.id}>
                <div>
                  <strong>{res.label}</strong> ({res.fileName}){" "}
                  {res.isDefault && <span className="badge-default">Default</span>}
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>
                    {res.extractedText.trim().length > 0
                      ? `${res.extractedText.trim().length} characters extracted`
                      : "0 characters extracted — click Parse resume or paste Resume Text below"}
                  </div>
                </div>
                <div className="actions-row" style={{ marginTop: 0 }}>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => void handleParseResume(res)}
                  >
                    Parse resume
                  </button>
                  {!res.isDefault && (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => void handleSetDefaultResume(res.id)}
                    >
                      Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() => void handleDeleteResume(res.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <form noValidate onSubmit={(e) => void handleSaveAll(e)}>
        <div className="section">
          <div className="row-between">
            <h2>Claude AI Settings (Stored Locally Only)</h2>
            <button className="btn" type="submit">
              Save Settings
            </button>
          </div>
          <div className="grid-2">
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
            <div className="field">
              <label htmlFor="claudeModel">Claude Model Name</label>
              <input
                id="claudeModel"
                value={claudeModel}
                onChange={(e) => setClaudeModel(e.target.value)}
                placeholder={DEFAULT_CLAUDE_MODEL}
              />
            </div>
          </div>
        </div>

        <div className="section">
          <h2>Personal Info &amp; Links</h2>
          <div className="grid-2">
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
              <label htmlFor="portfolioUrl">Portfolio / Website</label>
              <input
                id="portfolioUrl"
                value={profile.links.portfolioUrl}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    links: { ...profile.links, portfolioUrl: e.target.value }
                  })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="githubUrl">GitHub URL</label>
              <input
                id="githubUrl"
                value={profile.links.githubUrl}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    links: { ...profile.links, githubUrl: e.target.value }
                  })
                }
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="otherUrls">Other Links (comma-separated)</label>
            <input
              id="otherUrls"
              value={profile.links.otherUrls.join(", ")}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  links: { ...profile.links, otherUrls: splitCommaList(e.target.value) }
                })
              }
            />
          </div>
        </div>

        <div className="section">
          <h2>Work Details &amp; Skills</h2>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="workAuth">Work Authorization</label>
              <input
                id="workAuth"
                value={profile.workAuthorization}
                onChange={(e) => setProfile({ ...profile, workAuthorization: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="noticePeriod">Notice Period</label>
              <input
                id="noticePeriod"
                value={profile.noticePeriod}
                onChange={(e) => setProfile({ ...profile, noticePeriod: e.target.value })}
                placeholder="e.g. 2 weeks"
              />
            </div>
            <div className="field">
              <label htmlFor="expectedSalary">Expected Salary</label>
              <input
                id="expectedSalary"
                value={profile.expectedSalary}
                onChange={(e) => setProfile({ ...profile, expectedSalary: e.target.value })}
                placeholder="e.g. $140,000"
              />
            </div>
            <div className="field">
              <label htmlFor="yearsOfExperience">Years of Experience</label>
              <input
                id="yearsOfExperience"
                value={profile.yearsOfExperience}
                onChange={(e) => setProfile({ ...profile, yearsOfExperience: e.target.value })}
                placeholder="e.g. 4"
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="skills">Skills (comma-separated)</label>
            <input
              id="skills"
              value={profile.skills.join(", ")}
              onChange={(e) => setProfile({ ...profile, skills: splitCommaList(e.target.value) })}
              placeholder="TypeScript, React, Node.js, PostgreSQL"
            />
          </div>
          <div className="field">
            <label htmlFor="resumeText">Resume Text (fallback for AI scoring)</label>
            <textarea
              id="resumeText"
              rows={5}
              value={profile.resumeText}
              onChange={(e) => setProfile({ ...profile, resumeText: e.target.value })}
            />
          </div>
        </div>

        <div className="section">
          <div className="row-between">
            <h2>Education</h2>
            <button type="button" className="btn secondary" onClick={addEducation}>
              + Add Education
            </button>
          </div>
          {profile.education.map((edu, index) => (
            <div className="card-item grid-2" key={edu.id}>
              <div className="field">
                <label>School</label>
                <input
                  value={edu.school}
                  onChange={(e) => {
                    const next = [...profile.education];
                    next[index] = { ...edu, school: e.target.value };
                    setProfile({ ...profile, education: next });
                  }}
                />
              </div>
              <div className="field">
                <label>Degree &amp; Field</label>
                <input
                  value={edu.degree}
                  onChange={(e) => {
                    const next = [...profile.education];
                    next[index] = { ...edu, degree: e.target.value };
                    setProfile({ ...profile, education: next });
                  }}
                />
              </div>
              <div className="field">
                <label>Start Year</label>
                <input
                  value={edu.startYear}
                  onChange={(e) => {
                    const next = [...profile.education];
                    next[index] = { ...edu, startYear: e.target.value };
                    setProfile({ ...profile, education: next });
                  }}
                />
              </div>
              <div className="field">
                <label>End Year</label>
                <input
                  value={edu.endYear}
                  onChange={(e) => {
                    const next = [...profile.education];
                    next[index] = { ...edu, endYear: e.target.value };
                    setProfile({ ...profile, education: next });
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="section">
          <div className="row-between">
            <h2>Experience</h2>
            <button type="button" className="btn secondary" onClick={addExperience}>
              + Add Experience
            </button>
          </div>
          {profile.experience.map((exp, index) => (
            <div className="card-item" key={exp.id}>
              <div className="grid-2">
                <div className="field">
                  <label>Company</label>
                  <input
                    value={exp.company}
                    onChange={(e) => {
                      const next = [...profile.experience];
                      next[index] = { ...exp, company: e.target.value };
                      setProfile({ ...profile, experience: next });
                    }}
                  />
                </div>
                <div className="field">
                  <label>Title</label>
                  <input
                    value={exp.title}
                    onChange={(e) => {
                      const next = [...profile.experience];
                      next[index] = { ...exp, title: e.target.value };
                      setProfile({ ...profile, experience: next });
                    }}
                  />
                </div>
                <div className="field">
                  <label>Start Date</label>
                  <input
                    value={exp.startDate}
                    onChange={(e) => {
                      const next = [...profile.experience];
                      next[index] = { ...exp, startDate: e.target.value };
                      setProfile({ ...profile, experience: next });
                    }}
                  />
                </div>
                <div className="field">
                  <label>End Date</label>
                  <input
                    value={exp.endDate}
                    onChange={(e) => {
                      const next = [...profile.experience];
                      next[index] = { ...exp, endDate: e.target.value };
                      setProfile({ ...profile, experience: next });
                    }}
                  />
                </div>
              </div>
              <div className="field">
                <label>Description</label>
                <textarea
                  rows={2}
                  value={exp.description}
                  onChange={(e) => {
                    const next = [...profile.experience];
                    next[index] = { ...exp, description: e.target.value };
                    setProfile({ ...profile, experience: next });
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="section">
          <div className="row-between">
            <h2>Projects</h2>
            <button type="button" className="btn secondary" onClick={addProject}>
              + Add Project
            </button>
          </div>
          {profile.projects.map((proj, index) => (
            <div className="card-item" key={proj.id}>
              <div className="grid-2">
                <div className="field">
                  <label>Project Name</label>
                  <input
                    value={proj.name}
                    onChange={(e) => {
                      const next = [...profile.projects];
                      next[index] = { ...proj, name: e.target.value };
                      setProfile({ ...profile, projects: next });
                    }}
                  />
                </div>
                <div className="field">
                  <label>URL</label>
                  <input
                    value={proj.url}
                    onChange={(e) => {
                      const next = [...profile.projects];
                      next[index] = { ...proj, url: e.target.value };
                      setProfile({ ...profile, projects: next });
                    }}
                  />
                </div>
              </div>
              <div className="field">
                <label>Description</label>
                <textarea
                  rows={2}
                  value={proj.description}
                  onChange={(e) => {
                    const next = [...profile.projects];
                    next[index] = { ...proj, description: e.target.value };
                    setProfile({ ...profile, projects: next });
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="section">
          <h2>Optional EEO Answers (Default: Decline to answer)</h2>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="eeoGender">Gender</label>
              <input
                id="eeoGender"
                value={profile.eeo.gender}
                onChange={(e) =>
                  setProfile({ ...profile, eeo: { ...profile.eeo, gender: e.target.value } })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="eeoEthnicity">Ethnicity</label>
              <input
                id="eeoEthnicity"
                value={profile.eeo.ethnicity}
                onChange={(e) =>
                  setProfile({ ...profile, eeo: { ...profile.eeo, ethnicity: e.target.value } })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="eeoVeteran">Veteran Status</label>
              <input
                id="eeoVeteran"
                value={profile.eeo.veteranStatus}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    eeo: { ...profile.eeo, veteranStatus: e.target.value }
                  })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="eeoDisability">Disability Status</label>
              <input
                id="eeoDisability"
                value={profile.eeo.disabilityStatus}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    eeo: { ...profile.eeo, disabilityStatus: e.target.value }
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="section">
          <div className="row-between">
            <h2>Search Preferences</h2>
            <button
              type="button"
              className="btn secondary"
              onClick={handleApplyJuniorIndiaPreset}
            >
              Load Remote India · Intern/Junior Preset
            </button>
          </div>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="prefRoles">Roles (comma-separated)</label>
              <input
                id="prefRoles"
                value={searchPrefs.roles.join(", ")}
                onChange={(e) =>
                  setSearchPrefs({ ...searchPrefs, roles: splitCommaList(e.target.value) })
                }
                placeholder="Frontend Engineer, Full Stack Engineer"
              />
            </div>
            <div className="field">
              <label htmlFor="prefLocations">Locations (comma-separated)</label>
              <input
                id="prefLocations"
                value={searchPrefs.locations.join(", ")}
                onChange={(e) =>
                  setSearchPrefs({ ...searchPrefs, locations: splitCommaList(e.target.value) })
                }
                placeholder="San Francisco, New York"
              />
            </div>
            <div className="field">
              <label htmlFor="expLevel">Experience Level</label>
              <input
                id="expLevel"
                value={searchPrefs.experienceLevel}
                onChange={(e) =>
                  setSearchPrefs({ ...searchPrefs, experienceLevel: e.target.value })
                }
                placeholder="Internship, Entry Level, Junior"
              />
            </div>
            <div className="field">
              <label htmlFor="maxYearsExp">Max Years of Experience</label>
              <input
                id="maxYearsExp"
                type="number"
                min={0}
                max={30}
                value={searchPrefs.maxYearsExperience ?? ""}
                onChange={(e) =>
                  setSearchPrefs({
                    ...searchPrefs,
                    maxYearsExperience:
                      e.target.value === "" ? undefined : Math.max(0, Number(e.target.value))
                  })
                }
                placeholder="e.g. 1"
              />
            </div>
            <div className="field">
              <label htmlFor="minMonthlyUsd">Min Monthly Salary (USD)</label>
              <input
                id="minMonthlyUsd"
                type="number"
                min={0}
                value={searchPrefs.minMonthlySalaryUsd ?? ""}
                onChange={(e) =>
                  setSearchPrefs({
                    ...searchPrefs,
                    minMonthlySalaryUsd:
                      e.target.value === "" ? undefined : Math.max(0, Number(e.target.value))
                  })
                }
                placeholder="e.g. 1000"
              />
            </div>
            <div className="field">
              <label htmlFor="minHourlyUsd">Min Hourly Rate (USD)</label>
              <input
                id="minHourlyUsd"
                type="number"
                min={0}
                value={searchPrefs.minHourlyUsd ?? ""}
                onChange={(e) =>
                  setSearchPrefs({
                    ...searchPrefs,
                    minHourlyUsd:
                      e.target.value === "" ? undefined : Math.max(0, Number(e.target.value))
                  })
                }
                placeholder="e.g. 50"
              />
            </div>
            <div className="field">
              <label htmlFor="companySize">Company Size</label>
              <input
                id="companySize"
                value={searchPrefs.companySize}
                onChange={(e) => setSearchPrefs({ ...searchPrefs, companySize: e.target.value })}
                placeholder="11-50, 51-200"
              />
            </div>
            <div className="field">
              <label htmlFor="kwInclude">Keywords to Include (comma-separated)</label>
              <input
                id="kwInclude"
                value={searchPrefs.keywordsInclude.join(", ")}
                onChange={(e) =>
                  setSearchPrefs({
                    ...searchPrefs,
                    keywordsInclude: splitCommaList(e.target.value)
                  })
                }
                placeholder="TypeScript, React, AI"
              />
            </div>
            <div className="field">
              <label htmlFor="kwExclude">Keywords to Exclude (comma-separated)</label>
              <input
                id="kwExclude"
                value={searchPrefs.keywordsExclude.join(", ")}
                onChange={(e) =>
                  setSearchPrefs({
                    ...searchPrefs,
                    keywordsExclude: splitCommaList(e.target.value)
                  })
                }
                placeholder="PHP, WordPress"
              />
            </div>
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={searchPrefs.remote}
              onChange={(e) => setSearchPrefs({ ...searchPrefs, remote: e.target.checked })}
            />
            Remote only
          </label>
          <div className="field">
            <label htmlFor="dailyCap">Daily Logged Application Cap</label>
            <input
              id="dailyCap"
              type="number"
              min={1}
              max={200}
              value={dailyCap}
              onChange={(e) => setDailyCap(Number(e.target.value) || DEFAULT_DAILY_CAP)}
            />
          </div>
        </div>

        <div className="section">
          <h2>Safety, Site Toggles &amp; Appearance</h2>
          <div className="grid-2">
            <div>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={appSettings.enabledSites.wellfound}
                  onChange={(e) =>
                    setAppSettings({
                      ...appSettings,
                      enabledSites: { ...appSettings.enabledSites, wellfound: e.target.checked }
                    })
                  }
                />
                Enable on Wellfound
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={appSettings.enabledSites.greenhouse}
                  onChange={(e) =>
                    setAppSettings({
                      ...appSettings,
                      enabledSites: { ...appSettings.enabledSites, greenhouse: e.target.checked }
                    })
                  }
                />
                Enable on Greenhouse
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={appSettings.enabledSites.lever}
                  onChange={(e) =>
                    setAppSettings({
                      ...appSettings,
                      enabledSites: { ...appSettings.enabledSites, lever: e.target.checked }
                    })
                  }
                />
                Enable on Lever
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={appSettings.enabledSites.ashby}
                  onChange={(e) =>
                    setAppSettings({
                      ...appSettings,
                      enabledSites: { ...appSettings.enabledSites, ashby: e.target.checked }
                    })
                  }
                />
                Enable on Ashby
              </label>
            </div>
            <div>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={appSettings.reviewBeforeFill}
                  onChange={(e) =>
                    setAppSettings({ ...appSettings, reviewBeforeFill: e.target.checked })
                  }
                />
                Review before fill (preview fields &amp; confirm)
              </label>
              <div className="field">
                <label htmlFor="themeSelect">Theme</label>
                <select
                  id="themeSelect"
                  value={appSettings.theme}
                  onChange={(e) => {
                    const theme = e.target.value === "dark" ? "dark" : "light";
                    setAppSettings({ ...appSettings, theme });
                    document.documentElement.dataset.theme = theme;
                  }}
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="dailyAiLimit">
                  Daily AI Call Limit (Today: {aiCallsToday} / {appSettings.dailyAiLimit})
                </label>
                <input
                  id="dailyAiLimit"
                  type="number"
                  min={1}
                  max={500}
                  value={appSettings.dailyAiLimit}
                  onChange={(e) =>
                    setAppSettings({
                      ...appSettings,
                      dailyAiLimit: Math.max(1, Number(e.target.value) || 50)
                    })
                  }
                />
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn danger"
            onClick={() => void handleClearAllData()}
          >
            Clear all data
          </button>
        </div>

        <div className="actions-row">
          <button className="btn" type="submit">
            Save All Settings
          </button>
          {statusMsg && <span className="toast success" style={{ marginBottom: 0 }}>{statusMsg}</span>}
          {errorMsg && <span className="toast error" style={{ marginBottom: 0 }}>{errorMsg}</span>}
        </div>
      </form>
    </div>
  );
}
