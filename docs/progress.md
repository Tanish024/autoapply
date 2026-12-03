# ApplyPilot Progress

## Completed
- **Project Scaffold & MV3 Setup**: TypeScript, Vite multi-entry, React, ESLint, Vitest, minimum permissions (`storage`, `activeTab`, `scripting`) and restricted host permissions (Wellfound, Greenhouse, Lever, Ashby; no `<all_urls>`, no LinkedIn).
- **Profile Vault & Search Preferences**:
  - Defined `Profile` and `SearchPreferences` in `/src/types/index.ts`.
  - Implemented `chrome.storage.local` helpers, multi-resume PDF base64 vault, and JSON import/export in `/src/lib/storage.ts`.
  - Built `/src/lib/resumeParser.ts` (`pdfjs-dist` + rule-based extractor) and updated `/src/options/App.tsx`.
- **Autofill Engine**:
  - Created `/src/lib/fieldMap.ts` mapping keyword patterns (`firstName`, `lastName`, `fullName`, `email`, `phone`, `location`, `github`, `linkedin`, `portfolio`, `workAuthorization`, `sponsorship`, `noticePeriod`, `expectedSalary`, `yearsOfExperience`, `howDidYouHear`, `eeo*`) to `Profile` fields.
  - Built site-agnostic `/src/content/autofillEngine.ts` detecting `inputs`, `textareas`, `selects`, `radios`, `checkboxes`, and `file` inputs by label, `aria-label`, `placeholder`, `name`, `id`, and nearby text.
  - Implemented React/Vue-safe native value setters with `input`, `change`, and `blur` events, fuzzy option matching for selects/radios, `DataTransfer` PDF resume file assignment, light-green/yellow field highlighting, and strict no-overwrite protection.
  - Added per-site adapters in `/src/content/adapters/` (`wellfound.ts`, `greenhouse.ts`, `lever.ts`, `ashby.ts`, `index.ts`).
  - Updated `/src/popup/App.tsx` to pass the default resume and display `"X filled, Y skipped"`.
  - Added `jsdom` unit tests in `/tests/fieldMap.test.ts` and `/tests/autofillEngine.test.ts`.

## Assumptions
- `howDidYouHear` defaults to `"Job Board"` when not explicitly configured in `Profile`.
- `sponsorship` defaults to `"No"` unless `workAuthorization` mentions sponsorship.
- Resume file inputs are matched when descriptor contains `resume`/`cv` or when there is a single file input on the form.

## Remaining / Next
- Load unpacked `dist/` in Chrome (`chrome://extensions`) and verify live Wellfound, Greenhouse, Lever, and Ashby forms.
- Implement job scoring UI enhancements on Wellfound / ATS pages if needed.
