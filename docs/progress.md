# ApplyPilot Progress

## Completed
- **Project Scaffold & MV3 Setup**: TypeScript, Vite multi-entry + IIFE content bundle (`vite.content.config.ts`), React, ESLint, Vitest, minimum permissions (`storage`, `activeTab`, `scripting`) and restricted host permissions (Wellfound, Greenhouse, Lever, Ashby; no `<all_urls>`, no LinkedIn).
- **Profile Vault & Search Preferences**: `Profile` and `SearchPreferences` in `/src/types/index.ts`, `chrome.storage.local` vault + multi-resume PDF storage + JSON import/export in `/src/lib/storage.ts`, PDF parser in `/src/lib/resumeParser.ts`, Options UI in `/src/options/App.tsx`.
- **Autofill Engine & Site Adapters**: `/src/lib/fieldMap.ts`, `/src/content/autofillEngine.ts`, and resilient adapters in `/src/content/adapters/` with HTML fixtures and tests.
- **Match Score & Resume Picker**: Rule-based keyword & years-of-experience scorer in `/src/lib/matcher.ts`, color-coded scores, auto-selected best resume with override in `/src/popup/App.tsx`.
- **Wellfound On-Page Assistant**: `/src/lib/pacing.ts` (`ActionPacer` + `detectSafetyBlocker`), filter UI driver, card scorer + scroll toggle, on-page side panel, editable daily cap (default 20), and Wellfound terms notice.
- **AI Features with Anthropic Claude API**: Editable model name field, background-only API calls, <=250-word no-fabrication cover letter & custom question prompts, per-job-URL caching, clear error messages, and custom question `"Generate with AI"` -> editable preview -> `"Insert"` UI.
- **Application Tracker**: Submission detection banner (`"Mark as applied?"`), duplicate warning (`"You already applied on <date>"`), search, status filter, inline status edit, delete, and CSV export.
- **Safety & Polish**: Per-site toggles, `"Review before fill"` mode, `"Clear all data"`, dark mode, AI rate limiting & daily counter, `README.md`, and safety audit tests.
- **Full QA & Security Audit (`/docs/REPORT.md`)**:
  - Fixed `dist/content.js` Vite bundling to output a self-contained IIFE (`vite.content.config.ts` + `src/lib/base64.ts`) with zero ES `import` statements.
  - Fixed `detectFieldDescriptor` wrapper leak on flat forms, added safe `findLabelForElement` (`CSS.escape`) across adapters/Wellfound, expanded `previewAutofillFields` to cover selects/radios/checkboxes, fixed popup stale state & error toast flags, added Wellfound side-panel close button & scored-card skip flag, removed dead `src/content/ats.ts`, and added UI mount smoke tests (`tests/uiPages.test.tsx`).
  - Verified `npm run typecheck`, `npm run lint`, `npm run build`, and `npm test` (14 files, 37 tests) all pass.
- **Remote-India Intern/Junior & Salary Constraints**:
  - Extended `SearchPreferences` (`maxYearsExperience`, `minMonthlySalaryUsd`, `minHourlyUsd`) in `/src/types/index.ts`, `/src/lib/storage.ts`, `/src/lib/matcher.ts`, `/src/content/wellfound.ts`, and `/src/options/App.tsx`.
  - Enforced Remote-India, Intern/Entry/Junior (`<= 1 yr`), and min salary (`$1,000/mo` or `$50/hr`) in `scoreCandidateAgainstJob`, expanded skill keywords (`MERN`, `Express`, `React.js`, `OpenCV`, `Shell Scripting`, `Postman`, `Vercel`, `HTML5`, `CSS3`), and added a one-click preset button in Options.

## Remaining / Next
- Follow the Manual Test Checklist in `/docs/REPORT.md` to verify unpacked loading in `chrome://extensions` and live site selectors on Wellfound and Greenhouse.
