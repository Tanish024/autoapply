# ApplyPilot Progress

## Completed
- **Project Scaffold & MV3 Setup**: TypeScript, Vite multi-entry, React, ESLint, Vitest, minimum permissions (`storage`, `activeTab`, `scripting`) and restricted host permissions (Wellfound, Greenhouse, Lever, Ashby; no `<all_urls>`, no LinkedIn).
- **Profile Vault & Search Preferences**:
  - Defined `Profile` and `SearchPreferences` in `/src/types/index.ts`, local `chrome.storage.local` helpers + multi-resume vault + JSON import/export in `/src/lib/storage.ts`, PDF parser in `/src/lib/resumeParser.ts`, and Options UI in `/src/options/App.tsx`.
- **Autofill Engine & Site Adapters**:
  - Built `/src/lib/fieldMap.ts`, `/src/content/autofillEngine.ts`, and resilient adapters in `/src/content/adapters/` (`greenhouse.ts`, `lever.ts`, `ashby.ts`, `wellfound.ts`, `base.ts`, `index.ts`) with HTML fixtures and tests.
- **Match Score & Resume Picker**:
  - Built rule-based keyword & years-of-experience extractor and scorer in `/src/lib/matcher.ts` (no API required).
  - Compares job descriptions against `Profile.skills`, each `StoredResume`, and `SearchPreferences` (`keywordsInclude[]`, `keywordsExclude[]` forcing score `0` with reason).
  - Color-coded scores (`green` 70%+, `yellow` 40–69%, `red` <40%) in both Popup UI (`/src/popup/App.tsx`) and Wellfound page badges (`/src/content/wellfound.ts`).
  - Auto-selects the highest-scoring resume for autofill in the popup with a `<select>` override.
  - Added unit tests in `/tests/matcher.test.ts`.

## Assumptions
- Rule-based scoring is the primary instant scorer in the popup (`Score Match on Page`) so it works offline/without an API key; `src/lib/claude.ts` remains available for optional AI scoring.
- Matched `keywordsInclude` add a +5% boost (capped at 100%); insufficient years of experience deduct 5% per missing year (capped at -20%).

## Remaining / Next
- Load unpacked `dist/` in Chrome (`chrome://extensions`) and verify live Wellfound, Greenhouse, Lever, and Ashby workflows end-to-end.
