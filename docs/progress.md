# ApplyPilot Progress

## Completed
- **Project Scaffold & MV3 Setup**: TypeScript, Vite multi-entry, React, ESLint, Vitest, minimum permissions (`storage`, `activeTab`, `scripting`) and restricted host permissions (Wellfound, Greenhouse, Lever, Ashby; no `<all_urls>`, no LinkedIn).
- **Profile Vault & Search Preferences**:
  - Defined `Profile` (personal info, links, `education[]`, `experience[]`, `projects[]`, `skills[]`, `workAuthorization`, `noticePeriod`, `expectedSalary`, `yearsOfExperience`, optional `eeo` answers defaulting to `"Decline to answer"`) and `SearchPreferences` (`roles[]`, `locations[]`, `remote`, `experienceLevel`, `companySize`, `keywordsInclude[]`, `keywordsExclude[]`) in `/src/types/index.ts`.
  - Implemented `chrome.storage.local` helpers in `/src/lib/storage.ts` including multi-resume vault (`StoredResume` base64 storage, labels, default selection) and JSON import/export (`exportProfileBundle`, `importProfileBundle`).
  - Built `/src/lib/resumeParser.ts` using `pdfjs-dist` (`extractTextFromPdfBytes`) and a rule-based extractor (`parseResumeText`) for email, phone, links, and skills.
  - Updated `/src/options/App.tsx` with multi-section forms for Profile, SearchPreferences, Resume Vault (upload PDF as base64, "Parse resume" into form for user review before saving), and JSON Import/Export.
  - Added Vitest unit tests in `/tests/storage.test.ts` and `/tests/resumeParser.test.ts`.

## Assumptions
- `pdf.js` worker is loaded via `new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url)` so it bundles cleanly in Vite for extension pages.
- LinkedIn URLs found during resume parsing are filtered out to adhere to Global Rule 5 (no LinkedIn support).
- `Profile` and `SearchPreferences` are exported/imported together in a single versioned JSON bundle (`ProfileExportBundle`).

## Remaining / Next
- Load unpacked `dist/` in Chrome (`chrome://extensions`) and test PDF upload/parsing and live Wellfound/Greenhouse/Lever/Ashby autofill end-to-end.
- Enhance Wellfound filter application and ATS form field mapping for multi-page/custom dropdown fields as needed.
