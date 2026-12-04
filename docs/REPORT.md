# ApplyPilot QA & Security Audit Report

## 1. Summary

**Overall Status: PASS WITH ISSUES**

All static checks (`tsc --noEmit`, `eslint src tests`), production Vite builds (`dist/` including self-contained IIFE `dist/content.js`), and all **14 Vitest test files (37 tests)** pass after fixes. During the audit, several high-impact bugs were discovered and fixed—most critically that `dist/content.js` previously emitted ES module `import` statements (which fail at runtime in Chrome MV3 classic content scripts) and that `detectFieldDescriptor` could leak the first field's label onto later controls on flat forms.

Status is **PASS WITH ISSUES** rather than `PASS` because:
1. Branded Google Chrome (`158.0.8127.108`) ignores `--load-extension`, so live unpacked loading via `chrome://extensions` and live network/DOM testing on production Wellfound, Greenhouse, Lever, and Ashby pages could not be executed automatically in this environment.
2. Several minor architectural/UX items remain unfixed (documented in Section 4).

---

## 2. Checks Run and Results

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| Clean Dependency Install | `npm ci` | **PASS** | Installed 248 packages cleanly (`exit 0`); `npm audit` noted 3 dev/transitive advisories (1 moderate, 2 critical). |
| TypeScript Type Check | `npm run typecheck` (`tsc --noEmit`) | **PASS** | 0 type errors across `src/` and `tests/`. |
| Linter | `npm run lint` (`eslint src tests`) | **PASS** | 0 errors, 0 warnings. |
| Production Build | `npm run build` | **PASS** | Built `dist/background.js` (7.28 kB), `dist/content.js` (41.53 kB IIFE, 0 `import`/`export` statements), popup, options, tracker, and `pdf.worker.min`. |
| Unit & Fixture Tests | `npm test` (`vitest run`) | **PASS** | **14 test files passed, 37 tests passed** (jsdom + HTML fixtures + mocked Chrome/Claude APIs). |
| Security Pattern Scan | `Select-String` across `src/`, `public/` | **PASS** | 0 `innerHTML`, 0 `dangerouslySetInnerHTML`, 0 `eval`/`new Function`, 0 `<all_urls>`, 0 hardcoded API keys, 0 `.submit()` calls. |
| Headless Chrome Extension Load | `chrome.exe --load-extension=dist` | **NOT VERIFIED** | Branded Chrome `158.0.8127.108` ignores `--load-extension`; `chrome-extension://` targets returned `ERR_FILE_NOT_FOUND` for component ID. |
| React UI Page Smoke Render | `tests/uiPages.test.tsx` | **PASS** | Mounted `PopupApp`, `OptionsApp`, and `TrackerApp` in `jsdom` with 0 `console.error` calls. |

---

## 3. Bugs Found and Fixed

| File | Line(s) | What Was Wrong | How Fixed |
| :--- | :--- | :--- | :--- |
| `vite.config.ts`, `package.json`, `src/lib/resumeParser.ts` | `vite.config.ts:12`, `package.json:9` | `dist/content.js` was built with Rollup shared chunks (`import ... from "./assets/..."`) and pulled in `pdfjs-dist`, which crashes Chrome MV3 classic content scripts with `SyntaxError: Cannot use import statement outside a module`. | Extracted `src/lib/base64.ts`, created `vite.content.config.ts` to bundle `dist/content.js` as a single self-contained IIFE (41.53 kB, verified 0 `import`/`export`), and chained it in `npm run build`. |
| `src/content/autofillEngine.ts` | `103-105` | `detectFieldDescriptor` read `element.parentElement?.querySelector("label, span, p, div")`, which grabbed the **first** `<label>` in `<form>` when inputs were not wrapped in per-field `<div>`s, causing later selects/checkboxes to falsely match the first field. | Restricted `parentText` lookup to single-field wrappers (`tagName !== "FORM" && tagName !== "BODY" && querySelectorAll("input, select, textarea").length <= 1`). |
| `src/content/autofillEngine.ts`, `src/content/wellfound.ts`, `src/content/adapters/greenhouse.ts`, `lever.ts`, `wellfound.ts` | `autofillEngine.ts:329`, `wellfound.ts:65`, `greenhouse.ts:48`, `lever.ts:55`, `adapters/wellfound.ts:77` | Unescaped `element.id` interpolated into `querySelector(\`label[for="${id}"]\`)` throws `DOMException` on IDs with `:`, `.`, or `[`. | Added `findLabelForElement(doc, element)` using safe `CSS.escape` in `src/content/autofillEngine.ts:72-89` and replaced all raw interpolations. |
| `src/content/autofillEngine.ts` | `182-241` | `previewAutofillFields` ("Review before fill" mode) only previewed text inputs and file inputs, silently omitting `select`, `radio`, and `checkbox` fields that `Confirm & Fill` would fill. | Extended `previewAutofillFields` (`src/content/autofillEngine.ts:231-289`) to preview `select`, `radio`, and `checkbox` matches without mutating the DOM. |
| `src/popup/App.tsx` | `339-357`, `124-229`, `517` | `handleSaveToTracker` read stale React state `duplicateNotice` immediately after `setDuplicateNotice`; `setIsError` was not updated on filter/score/tracker errors; Wellfound `DisplayedMatch` dropped `company`; `navigator.clipboard.writeText` lacked `try/catch`. | Used local `dupMsg`, added `company` to `DisplayedMatch`, set `setIsError` consistently across all handlers, and wrapped clipboard copy in `async`/`try/catch`. |
| `src/content/wellfound.ts` | `266-280`, `307-351` | Scroll re-scoring re-processed already-scored cards on every scroll event; `renderWellfoundSidePanel` had no close button. | Added `data-applypilot-scored="true"` guard in `scoreWellfoundCardsOnPage` and added a `×` close button to `renderWellfoundSidePanel`. |
| `src/lib/storage.ts` | `297` | `upsertTrackedApplication` matched `item.url === app.url` without URL normalization or empty-string check. | Normalized URLs with `normalizeJobCacheKey` and guarded against empty `app.url` (`src/lib/storage.ts:296-301`). |
| `src/background/index.ts` | `57`, `74`, `113` | `checkAiRateLimit()` ran before `getApiKey()` validation, consuming a rate-limit slot even when no API key was configured. | Moved `!apiKey.trim()` check ahead of `checkAiRateLimit()`. |
| `src/content/ats.ts` | `1-40` | Dead leftover file from initial scaffold, unused after `src/content/adapters/*` was introduced. | Removed `src/content/ats.ts`. |

---

## 4. Bugs Found and NOT Fixed

| File | Line(s) | Issue | Why Not Fixed | Suggested Fix |
| :--- | :--- | :--- | :--- | :--- |
| `src/lib/formFiller.ts` | `1-176` | Legacy autofill module duplicates `src/content/autofillEngine.ts` (only imported by `tests/formFiller.test.ts`). | Left intact to avoid breaking existing test coverage in `tests/formFiller.test.ts`. | Migrate `tests/formFiller.test.ts` to test `runAutofillEngine` and delete `src/lib/formFiller.ts`. |
| `src/content/adapters/greenhouse.ts`, `lever.ts`, `ashby.ts`, `wellfound.ts` | `getExtraDescriptor` | `element.closest("div, fieldset, section")` can still pick up a sibling label if a site groups multiple inputs inside one shared `<div>`. | Low risk on standard Greenhouse/Lever/Ashby per-field wrappers; kept to preserve fixture behavior. | Apply the same `<= 1` control check from `detectFieldDescriptor` inside adapter `getExtraDescriptor`. |
| `src/content/wellfound.ts` | `343-348` | If a Wellfound card is re-scored after clearing `data-applypilot-scored`, `data-applypilot-click-bound` keeps the earlier `best` score closure. | Scroll scoring now skips already-scored cards, so closure won't drift during normal scroll. | Store the latest `ResumeMatchResult` in a `WeakMap<HTMLElement, ResumeMatchResult>` keyed by card element. |
| `src/lib/fieldMap.ts` | `68-73` | Includes a regex rule `/linkedin/i` for ATS forms that have a "LinkedIn URL" input, reading only from `profile.links.otherUrls` if the user manually added one. | Requested in the Autofill Engine specification; does not interact with `linkedin.com`. | Confirm whether to keep for ATS form field compatibility or remove entirely. |
| `src/background/index.ts` | `23-49` | `AI_CALL_TIMESTAMPS` is kept in-memory in the MV3 service worker; if Chrome terminates an idle service worker within 60 seconds, the 10/min burst counter resets (though the daily limit in `chrome.storage.local` persists). | Acceptable for user-clicked actions; no background loops exist. | Persist recent timestamps in `chrome.storage.session` or `chrome.storage.local` if stricter burst enforcement across worker restarts is desired. |

---

## 5. Security Findings

- **API Key Handling**:
  - `src/options/App.tsx:428` uses `type="password"` and saves to `chrome.storage.local` (`applypilot_claude_api_key`).
  - `src/lib/claude.ts:68` sends `x-api-key` exclusively to `https://api.anthropic.com/v1/messages`.
  - Confirmed via search that the API key is never logged (`console.*`) and never transmitted anywhere else.
- **Manifest V3 Permissions (`public/manifest.json`)**:
  - `permissions`: `["storage", "activeTab", "scripting"]` — minimal.
  - `host_permissions` and `content_scripts.matches`: strictly limited to `wellfound.com`, `*.wellfound.com`, `boards.greenhouse.io`, `job-boards.greenhouse.io`, `jobs.lever.co`, and `jobs.ashbyhq.com`. No `<all_urls>`, no `linkedin.com`.
  - No `unsafe-eval`, no remote code, no inline scripts in HTML entry points.
- **XSS / DOM Injection**:
  - Zero occurrences of `innerHTML`, `outerHTML`, `document.write`, `dangerouslySetInnerHTML`, `eval`, or `new Function` in `src/` or `public/`.
  - All injected badges, side panels, custom question boxes, and submission banners use `document.createElement` and `.textContent`.
- **Data Privacy**:
  - No analytics, telemetry, or external calls other than user-triggered Anthropic Claude API calls (`src/lib/claude.ts:64`).

---

## 6. Safety Rules Verification

| Safety Rule | Code Evidence | Verification Result |
| :--- | :--- | :--- |
| **(a) Never auto-submit or auto-click Submit/Apply** | `src/content/autofillEngine.ts:259` excludes `input[type='submit']`, `[type='button']`, `[type='reset']`; `src/content/wellfound.ts:37-44` explicitly excludes `button[type='submit']` and `/submit\|apply now\|easy apply/i` text; `src/content/submissionDetector.ts:139` only *listens* for user `submit` events and never calls `.submit()` or `.click()` on submit buttons. | **PASS** (verified by code inspection & `tests/safetyAudit.test.ts` + `tests/formFiller.test.ts`). |
| **(b) No background crawling or scheduled scraping** | No `chrome.alarms`, `setInterval`, `chrome.tabs.create` loops, or background `fetch` of job sites anywhere in `src/background/index.ts` or `src/content/`. Scroll listener in `src/content/wellfound.ts:371-401` only runs while `watchScroll` is enabled after user clicks `"Score this page"` and only reads DOM cards already loaded. | **PASS** (verified by code inspection). |
| **(c) Wellfound pacing delays (800–2500 ms), 15 actions/min limit, daily cap, CAPTCHA/rate-limit stop** | `ActionPacer` in `src/lib/pacing.ts:13-50` defaults `minDelayMs = 800`, `maxDelayMs = 2500`, `maxActionsPerMinute = 15`. `detectSafetyBlocker` (`src/lib/pacing.ts:53-91`) stops on CAPTCHA/turnstile/human verification, rate-limit/429 text, and unexpected login prompts, checked in `src/content/index.ts:43-48` and `src/content/wellfound.ts:98,296`. Daily cap (`DEFAULT_DAILY_CAP = 20`) is enforced in `src/lib/storage.ts:398-430` and surfaced in `src/popup/App.tsx:403-411`. | **PASS** (verified by code inspection & `tests/wellfoundAssistant.test.ts`). |

---

## 7. Features Incomplete or Only Partly Working

1. **Multi-step / dynamic custom dropdowns (Ashby, Wellfound, Greenhouse React-Select)**: The autofill engine handles native `<select>`, `<input>`, `<textarea>`, `<input type="radio">`, `<input type="checkbox">`, and `<input type="file">`. Custom `div[role="combobox"]` / React-Select widgets that do not use a backing `<select>` or `<input>` are highlighted yellow (skipped) for manual selection.
2. **Education / Experience array autofill**: `Profile` stores `education[]`, `experience[]`, and `projects[]`, which are passed to Claude prompts (`src/lib/claude.ts:21-48`), while DOM autofill focuses on single-value fields (`firstName`, `lastName`, `fullName`, `email`, `phone`, `location`, `github`, `portfolio`, `workAuthorization`, `sponsorship`, `noticePeriod`, `expectedSalary`, `yearsOfExperience`, `eeo*`) plus PDF resume upload.
3. **Extension icons**: `public/manifest.json` omits `icons` (Chrome uses default puzzle/letter icon when loaded unpacked).

---

## 8. Sites / Selectors Most Likely to Break

1. **Wellfound (`wellfound.com`)**:
   - Filter panel open/confirm buttons (`findButtonByText` matching `/^filters?$/i`, `/^(apply filters|show results|done|save filters)$/i`) and filter inputs (`/role|job title/i`, `/company size/i`) rely on Wellfound's current button text and input labels. Wellfound frequently uses custom button-triggered popovers/comboboxes for Experience and Company Size rather than native `<select>` elements.
   - Card containers (`[data-test='StartupResult']`, `[data-test='JobSearchResult']`, `article`, `[role='listitem']`) may change if Wellfound updates `data-test` attributes.
2. **Ashby (`jobs.ashbyhq.com`)**:
   - Uses custom React components for some yes/no and location fields (`role="combobox"` / button groups) that may not expose native `<select>` options.
3. **Greenhouse (`job-boards.greenhouse.io`)**:
   - Newer React-based `job-boards.greenhouse.io` pages often wrap EEO and sponsorship questions in React-Select `combobox`es rather than native `<select>` elements (unlike classic `boards.greenhouse.io`).
4. **Lever (`jobs.lever.co`)**:
   - Custom application questions rendered inside `li.application-question` with `textarea` / `input` generally match well, though multi-checkbox custom questions without matching profile rules will be flagged yellow for manual review.

---

## 9. Not Verified

1. **Live Chrome Extension GUI Loading**: Branded Chrome `158.0.8127.108` disables `--load-extension` CLI loading, so opening the popup, options, and tracker pages inside an actual `chrome-extension://<id>` runtime with real `chrome.storage.local` and `chrome.tabs` could not be automated here.
2. **Live Third-Party Websites**: Real DOM behavior on live `wellfound.com`, `boards.greenhouse.io`, `job-boards.greenhouse.io`, `jobs.lever.co`, and `jobs.ashbyhq.com` pages (including `DataTransfer` PDF upload acceptance by each site's React file dropzone and Wellfound infinite scroll pagination).
3. **Live Anthropic Claude API Call**: Tested with mocked `fetch` responses (`tests/claude.test.ts`), not against a live API key.

---

## 10. Manual Test Checklist (Real Wellfound & Greenhouse Pages)

1. **Install & Setup**:
   - Run `npm run build`, open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, select `dist/`.
   - Open **Options & Resume** from the popup; verify dark/light mode toggle, upload a real PDF resume, click **Parse resume**, verify extracted email/phone/links/skills, save settings, and confirm zero console errors in DevTools.
2. **Wellfound (`https://wellfound.com/jobs`)**:
   - Open the popup and confirm the terms notice and daily cap counter are visible.
   - Click **Apply my filters**; verify it paces actions (~1–2s apart), sets Role/Location/Remote if present, and shows `"Couldn't set filter X, please set it manually"` for any custom popover filters.
   - Click **Score this page**; verify green/yellow/red badges appear on loaded cards without opening new tabs. Toggle **Re-score on scroll**, scroll down, and verify newly loaded cards get badges.
   - Click a job card / open a job; verify the on-page side panel appears with Match % and Matched/Missing keywords.
   - Open an application modal; click **Autofill Form** (or **Preview Autofill** with *Review before fill* enabled); verify fields fill light green, unmatched fields highlight yellow, cover note box fills, and **Submit/Apply is NOT clicked**.
3. **Greenhouse (`https://boards.greenhouse.io/...` or `https://job-boards.greenhouse.io/...`)**:
   - Click **Score this page** and verify the best matching resume is auto-selected in the popup.
   - Click **Autofill Form**; verify First Name, Last Name, Email, Phone, Resume PDF upload, custom questions, and EEO `<select>` fields (defaulting to `"Decline to answer"`).
   - Click **Generate with AI** next to an open-text question (requires Claude API key in Options), edit the preview, and click **Insert**.
   - Manually submit a test/real application (or cancel before final submit if testing) and verify the **"Mark as applied?"** banner appears; confirm it logs to **Application Tracker** only after clicking **Confirm**, and verify duplicate warning appears if revisited.
4. **Application Tracker**:
   - Open **Application Tracker**, test search, status filter, inline status dropdown edit, delete, and **Export to CSV**.

---

## 11. Recommended Next Steps

1. Run the **Manual Test Checklist** above on live Wellfound and `job-boards.greenhouse.io` pages and record any changed DOM selectors (especially Wellfound filter popovers and Greenhouse React-Select EEO widgets).
2. Add `div[role="combobox"]` support in `src/content/autofillEngine.ts` if React-Select dropdowns are encountered frequently on `job-boards.greenhouse.io` and `jobs.ashbyhq.com`.
3. Remove legacy `src/lib/formFiller.ts` once `tests/formFiller.test.ts` is pointed at `runAutofillEngine`.
4. Add 16x16 / 48x48 / 128x128 extension icons under `public/icons/` before Chrome Web Store packaging.
