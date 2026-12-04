# ApplyPilot Progress

## Completed
- **Project Scaffold & MV3 Setup**: TypeScript, Vite multi-entry, React, ESLint, Vitest, minimum permissions (`storage`, `activeTab`, `scripting`) and restricted host permissions (Wellfound, Greenhouse, Lever, Ashby; no `<all_urls>`, no LinkedIn).
- **Profile Vault & Search Preferences**: `Profile` and `SearchPreferences` in `/src/types/index.ts`, `chrome.storage.local` vault + multi-resume PDF storage + JSON import/export in `/src/lib/storage.ts`, PDF parser in `/src/lib/resumeParser.ts`, Options UI in `/src/options/App.tsx`.
- **Autofill Engine & Site Adapters**: `/src/lib/fieldMap.ts`, `/src/content/autofillEngine.ts`, and resilient adapters in `/src/content/adapters/` with HTML fixtures and tests.
- **Match Score & Resume Picker**: Rule-based keyword & years-of-experience scorer in `/src/lib/matcher.ts`, color-coded scores, auto-selected best resume with override in `/src/popup/App.tsx`.
- **Wellfound On-Page Assistant**: `/src/lib/pacing.ts` (`ActionPacer` + `detectSafetyBlocker`), filter UI driver, card scorer + scroll toggle, on-page side panel, editable daily cap (default 20), and Wellfound terms notice.
- **AI Features with Anthropic Claude API**: Editable model name field, background-only API calls, <=250-word no-fabrication cover letter & custom question prompts, per-job-URL caching, clear error messages, and custom question `"Generate with AI"` -> editable preview -> `"Insert"` UI.
- **Application Tracker**: Submission detection banner (`"Mark as applied?"`), duplicate warning (`"You already applied on <date>"`), search, status filter, inline status edit, delete, and CSV export.
- **Safety & Polish**:
  - Added per-site on/off toggles, `"Review before fill"` preview & confirm mode, `"Clear all data"` button, and light/dark theme toggle in `/src/options/App.tsx` and `/src/popup/App.tsx`.
  - Enforced per-minute (10/min) and daily AI call rate limits (`dailyAiLimit`, default 50) with a daily AI usage counter in `/src/background/index.ts`, `/src/lib/storage.ts`, `/src/options/App.tsx`, and `/src/popup/App.tsx`.
  - Audited and verified with `/tests/safetyAudit.test.ts` that no code path ever clicks Submit or Apply automatically.
  - Polished CSS variables, dark mode, loading states, empty states, and error/success toasts across Popup, Options, and Tracker.
  - Added `README.md` with load-unpacked install steps, usage guide, and privacy statement.

## Assumptions
- `reviewBeforeFill` defaults to `false` so standard autofill works in one click unless the user enables preview-and-confirm mode in Options.
- Daily AI call limit defaults to `50` calls/day (editable in Options) alongside a `10` calls/minute burst limit; cached AI responses do not increment the counter.

## Remaining / Next
- Load unpacked `dist/` in Chrome (`chrome://extensions`) for manual end-to-end verification on live sites.
