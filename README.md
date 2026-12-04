# ApplyPilot

ApplyPilot is a Manifest V3 Chrome extension that works strictly inside job pages you have open. Its primary target is **Wellfound**, and it also supports **Greenhouse**, **Lever**, and **Ashby** application forms.

> **Important:** ApplyPilot **never** auto-submits or clicks Submit/Apply on any job application. You review every field and submit every application yourself.

---

## Install (Load Unpacked)

1. **Clone & install dependencies**
   ```bash
   git clone https://github.com/Tanish024/autoapply.git
   cd autoapply
   npm install
   ```
2. **Build the extension**
   ```bash
   npm run build
   ```
   This compiles TypeScript and bundles the Manifest V3 extension into `dist/`.
3. **Load in Chrome**
   - Open `chrome://extensions/`
   - Enable **Developer mode** (top right)
   - Click **Load unpacked** and select the `dist/` folder.

---

## Usage

1. **Configure your Profile Vault & Settings**
   - Open **Options & Resume** from the ApplyPilot popup.
   - Upload one or more PDF resumes (stored locally as base64 with labels such as `Backend` or `Full Stack`), set a default, and click **Parse resume** to extract email, phone, links, and skills into the form for review before saving.
   - Configure **Search Preferences** (roles, locations, remote, experience level, company size, include/exclude keywords).
   - Optionally add your own **Anthropic Claude API key** and preferred model name.
   - Toggle **Per-site enable/disable**, **Review before fill** mode, **Light/Dark theme**, **Daily Application Cap**, and **Daily AI Call Limit**.
2. **Wellfound On-Page Assistant**
   - Open a `wellfound.com` jobs page.
   - Click **Apply my filters** in the popup to drive the filter UI with human-like pacing.
   - Click **Score this page** to score loaded job cards (green 70%+, yellow 40–69%, red <40%) and auto-select the highest-scoring resume. Enable **Re-score new cards on scroll** if desired.
3. **Autofill & AI Assistance**
   - On Wellfound, Greenhouse, Lever, or Ashby forms, click **Autofill Form** (or **Preview Autofill** when *Review before fill* is enabled).
   - Use **Generate Cover Note (AI)** in the popup or **Generate with AI** next to open-text custom questions to draft concise, profile-grounded answers you can edit and insert.
4. **Application Tracker**
   - Confirm the **"Mark as applied?"** banner after submitting an application, or click **Save to Tracker** in the popup.
   - Open **Application Tracker** to search, filter by status, edit statuses inline, check duplicate warnings, and **Export to CSV**.

---

## Privacy & Safety

- **100% Local Data**: Your profile, resumes, API key, search preferences, and application tracker are stored exclusively in `chrome.storage.local` on your device.
- **No Analytics or Tracking**: ApplyPilot collects zero telemetry, analytics, or usage tracking.
- **No Background Crawling**: No scheduled scraping or multi-tab automation. Actions run only when you click a button in the popup on the active tab.
- **Minimum Permissions**: Requests only `storage`, `activeTab`, `scripting`, and host permissions for `wellfound.com`, `boards.greenhouse.io`, `job-boards.greenhouse.io`, `jobs.lever.co`, and `jobs.ashbyhq.com` (no `<all_urls>`, no LinkedIn support).
- **Direct User-Triggered AI Calls**: The only external network request is to `https://api.anthropic.com/v1/messages` using your own Claude API key when you trigger an AI action, subject to per-minute and daily rate limits.
