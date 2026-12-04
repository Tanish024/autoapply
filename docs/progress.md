# ApplyPilot Progress

## Completed
- **Project Scaffold & MV3 Setup**: TypeScript, Vite multi-entry, React, ESLint, Vitest, minimum permissions (`storage`, `activeTab`, `scripting`) and restricted host permissions (Wellfound, Greenhouse, Lever, Ashby; no `<all_urls>`, no LinkedIn).
- **Profile Vault & Search Preferences**: `Profile` and `SearchPreferences` in `/src/types/index.ts`, `chrome.storage.local` vault + multi-resume PDF storage + JSON import/export in `/src/lib/storage.ts`, PDF parser in `/src/lib/resumeParser.ts`, Options UI in `/src/options/App.tsx`.
- **Autofill Engine & Site Adapters**: `/src/lib/fieldMap.ts`, `/src/content/autofillEngine.ts`, and resilient adapters in `/src/content/adapters/` with HTML fixtures and tests.
- **Match Score & Resume Picker**: Rule-based keyword & years-of-experience scorer in `/src/lib/matcher.ts`, color-coded scores, auto-selected best resume with override in `/src/popup/App.tsx`.
- **Wellfound On-Page Assistant**: `/src/lib/pacing.ts` (`ActionPacer` + `detectSafetyBlocker`), filter UI driver, card scorer + scroll toggle, on-page side panel, editable daily cap (default 20), and Wellfound terms notice.
- **AI Features with Anthropic Claude API**:
  - Added editable Claude model name field (default `claude-3-5-sonnet-latest`) alongside the API key in `/src/options/App.tsx` and `/src/lib/storage.ts`.
  - Routed all Claude API calls (`SCORE_JOBS`, `GENERATE_COVER_LETTER`, `ANSWER_CUSTOM_QUESTION`) exclusively through the background service worker (`/src/background/index.ts`).
  - Added <=250-word, human-toned, no-fabrication prompts in `/src/lib/claude.ts` with clear error messages (missing key, 429 rate limit, 401/403 invalid key, network failure).
  - Added per-job-URL caching (`getJobAiCache`, `saveJobAiCache`) in `chrome.storage.local`.
  - Added `"Generate Cover Note (AI)"` preview/copy in `/src/popup/App.tsx` and open-text custom question `"Generate with AI"` -> editable preview -> `"Insert"` UI in `/src/content/customQuestions.ts`.
  - Added mocked API tests in `/tests/claude.test.ts` and `/tests/aiAssistant.test.ts`.

## Assumptions
- Per-job-URL AI cache normalizes URLs by `origin + pathname` so tracking query params do not bust the cache.
- Custom question assistants attach to `<textarea>` fields when Autofill runs so the user sees "Generate with AI" next to open-text questions without any background scraping.

## Remaining / Next
- Load unpacked `dist/` in Chrome (`chrome://extensions`) and verify live Wellfound, Greenhouse, Lever, and Ashby workflows end-to-end.
