# ApplyPilot Progress

## Completed
- Initialized Manifest V3 Chrome extension project with TypeScript, Vite (multi-entry), React, ESLint, and Vitest.
- Configured minimum permissions in `public/manifest.json` (`storage`, `activeTab`, `scripting`) and restricted host permissions (`wellfound.com`, `boards.greenhouse.io`, `job-boards.greenhouse.io`, `jobs.lever.co`, `jobs.ashbyhq.com`), with no `<all_urls>` and no LinkedIn support.
- Created `/src/types/index.ts` for shared types (`UserProfile`, `SearchFilters`, `JobPosting`, `JobScore`, `TrackedApplication`, `ExtensionMessage`).
- Created `/src/lib/storage.ts` for local-only persistence in `chrome.storage.local` (Claude API key, user profile/resume, Wellfound filters, and application tracker).
- Created `/src/lib/platform.ts` for strict URL platform detection.
- Created `/src/lib/claude.ts` for user-triggered job scoring against the user's resume using their own Claude API key.
- Created `/src/lib/formFiller.ts` for safe form autofill across Wellfound, Greenhouse, Lever, and Ashby without ever clicking Submit/Apply.
- Implemented `/src/content/` (`wellfound.ts`, `ats.ts`, `index.ts`) and `/src/background/index.ts` with strictly user-triggered actions in the active tab (no background crawling, scheduled scraping, or multi-tab automation).
- Built React UI pages for `/src/popup`, `/src/options`, and `/src/tracker`.
- Added unit tests in `/tests/` (`platform.test.ts`, `formFiller.test.ts`, `claude.test.ts`).

## Assumptions
- Used plain Vite multi-entry build instead of CRXJS for deterministic MV3 bundling with Vite 6 and TypeScript 5.7.
- Used `anthropic-dangerous-direct-browser-access: true` header for direct user-triggered Claude API calls from the extension background worker so no external proxy or extra host permission is needed.
- Wellfound, Greenhouse, Lever, and Ashby DOM selectors use resilient attribute/role fallbacks since live DOM structures can vary across job boards.

## Remaining / Next
- Load unpacked `dist/` in Chrome (`chrome://extensions`) and verify live DOM selectors against active Wellfound, Greenhouse, Lever, and Ashby application pages.
- Optionally add extension icons in `public/` if desired for Chrome Web Store packaging.
