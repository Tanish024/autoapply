# ApplyPilot Progress

## Completed
- **Project Scaffold & MV3 Setup**: TypeScript, Vite multi-entry, React, ESLint, Vitest, minimum permissions (`storage`, `activeTab`, `scripting`) and restricted host permissions (Wellfound, Greenhouse, Lever, Ashby; no `<all_urls>`, no LinkedIn).
- **Profile Vault & Search Preferences**: `Profile` and `SearchPreferences` in `/src/types/index.ts`, `chrome.storage.local` vault + multi-resume PDF storage + JSON import/export in `/src/lib/storage.ts`, PDF parser in `/src/lib/resumeParser.ts`, Options UI in `/src/options/App.tsx`.
- **Autofill Engine & Site Adapters**: `/src/lib/fieldMap.ts`, `/src/content/autofillEngine.ts`, and resilient adapters in `/src/content/adapters/` with HTML fixtures and tests.
- **Match Score & Resume Picker**: Rule-based keyword & years-of-experience scorer in `/src/lib/matcher.ts`, color-coded scores, auto-selected best resume with override in `/src/popup/App.tsx`.
- **Wellfound On-Page Assistant**: `/src/lib/pacing.ts` (`ActionPacer` + `detectSafetyBlocker`), filter UI driver, card scorer + scroll toggle, on-page side panel, editable daily cap (default 20), and Wellfound terms notice.
- **AI Features with Anthropic Claude API**: Editable model name field, background-only API calls, <=250-word no-fabrication cover letter & custom question prompts, per-job-URL caching, clear error messages, and custom question `"Generate with AI"` -> editable preview -> `"Insert"` UI.
- **Application Tracker**:
  - Updated `TrackedApplication` (`Saved`, `Applied`, `Interview`, `Rejected`, `Offer`, plus `resumeUsed` and `score`) in `/src/types/index.ts`.
  - Added `findDuplicateApplication` and `exportApplicationsToCsv` in `/src/lib/storage.ts`.
  - Built `/src/content/submissionDetector.ts` to detect form `submit` events and confirmation pages, showing `"Mark as applied?"` (with `"You already applied on <date>"` duplicate warning) and logging ONLY after user confirmation.
  - Updated `/src/tracker/App.tsx` with search, status filter, inline status edit, delete, and Export to CSV.
  - Added tests in `/tests/tracker.test.ts`.

## Assumptions
- Duplicate detection matches either normalized URL (`origin + pathname`) or case-insensitive `company + title`.
- Submission confirmation detection checks both confirmation URL paths (`/thanks`, `/thank-you`, `/confirmation`, `/submitted`) and confirmation body text.

## Remaining / Next
- Load unpacked `dist/` in Chrome (`chrome://extensions`) and verify all workflows end-to-end on live job pages.
