# ApplyPilot Progress

## Completed
- **Project Scaffold & MV3 Setup**: TypeScript, Vite multi-entry, React, ESLint, Vitest, minimum permissions (`storage`, `activeTab`, `scripting`) and restricted host permissions (Wellfound, Greenhouse, Lever, Ashby; no `<all_urls>`, no LinkedIn).
- **Profile Vault & Search Preferences**: `Profile` and `SearchPreferences` in `/src/types/index.ts`, `chrome.storage.local` vault + multi-resume PDF storage + JSON import/export in `/src/lib/storage.ts`, PDF parser in `/src/lib/resumeParser.ts`, Options UI in `/src/options/App.tsx`.
- **Autofill Engine & Site Adapters**: `/src/lib/fieldMap.ts`, `/src/content/autofillEngine.ts`, and resilient adapters in `/src/content/adapters/` (`greenhouse.ts`, `lever.ts`, `ashby.ts`, `wellfound.ts`, `base.ts`, `index.ts`) with HTML fixtures and tests.
- **Match Score & Resume Picker**: Rule-based keyword & years-of-experience scorer in `/src/lib/matcher.ts`, color-coded scores (`green` 70%+, `yellow` 40–69%, `red` <40%), include/exclude rules, auto-selected best resume with override in `/src/popup/App.tsx`.
- **Wellfound On-Page Assistant**:
  - Added `/src/lib/pacing.ts` (`ActionPacer` with 800–2500 ms random delays & 15 actions/min limit, plus `detectSafetyBlocker` for CAPTCHA / human-verification / rate-limit / unexpected login).
  - Implemented `"Apply my filters"` UI driver (`driveWellfoundFilters`) with per-filter manual fallback warnings, `"Score this page"` card scorer (`scoreWellfoundCardsOnPage`) with toggleable scroll re-scoring, and an on-page job side panel (`renderWellfoundSidePanel`) in `/src/content/wellfound.ts`.
  - Added editable daily logged application cap (default 20) in `/src/lib/storage.ts`, `/src/options/App.tsx`, and `/src/popup/App.tsx` with nearing/reached cap warnings and the Wellfound terms notice.
  - Added fixture-based tests in `/tests/wellfoundAssistant.test.ts` and `/tests/fixtures/wellfound-search.html`.

## Assumptions
- Daily cap warning triggers at 80% of the configured daily cap (default 16 of 20) and escalates at 100%.
- Scroll re-scoring uses a 400 ms debounce and only runs while the user has the "Re-score new cards on scroll" toggle enabled.

## Remaining / Next
- Load unpacked `dist/` in Chrome (`chrome://extensions`) and verify live Wellfound, Greenhouse, Lever, and Ashby workflows end-to-end.
