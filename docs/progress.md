# ApplyPilot Progress

## Completed
- **Project Scaffold & MV3 Setup**: TypeScript, Vite multi-entry, React, ESLint, Vitest, minimum permissions (`storage`, `activeTab`, `scripting`) and restricted host permissions (Wellfound, Greenhouse, Lever, Ashby; no `<all_urls>`, no LinkedIn).
- **Profile Vault & Search Preferences**:
  - Defined `Profile` and `SearchPreferences` in `/src/types/index.ts`.
  - Implemented `chrome.storage.local` helpers, multi-resume PDF base64 vault, and JSON import/export in `/src/lib/storage.ts`.
  - Built `/src/lib/resumeParser.ts` (`pdfjs-dist` + rule-based extractor) and updated `/src/options/App.tsx`.
- **Autofill Engine & Site Adapters**:
  - Created `/src/lib/fieldMap.ts` and site-agnostic `/src/content/autofillEngine.ts`.
  - Implemented `detect()`, `fill()`, and `extractJob()` on all four adapters in `/src/content/adapters/` (`greenhouse.ts`, `lever.ts`, `ashby.ts`, `wellfound.ts`, `base.ts`, `index.ts`) using resilient semantic selectors (`label`, `aria-label`, `role`, `fieldset`, `main`, `h1`/`h2`, `[role="dialog"]`).
  - Added automatic fallback to the generic autofill engine (`fillWithFallback`) if any adapter step fails.
  - Added HTML fixtures in `/tests/fixtures/` (`greenhouse.html`, `lever.html`, `ashby.html`, `wellfound.html`) and Vitest tests in `/tests/adapters.test.ts`.

## Assumptions
- Wellfound's cover note box (`textarea`) is populated with a concise summary built from `Profile.fullName`, `Profile.yearsOfExperience`, and top `Profile.skills` if empty.
- Greenhouse EEO selects default to `profile.eeo` (`"Decline to answer"` by default) via fuzzy matching.

## Remaining / Next
- Load unpacked `dist/` in Chrome (`chrome://extensions`) and verify live Wellfound, Greenhouse, Lever, and Ashby forms.
