# Decisions

Short log of choices and why, newest last. Each one is open to change after feedback.

## 13 Dec 2026, first version

| Decision | Why | What I gave up |
|---|---|---|
| **Web page, processed in the browser** | The office manager only has to open a link, with nothing to install. Applicant data never reaches a server, so a public URL is safe without a login. | No history between weeks and no sending emails from the server. Both are listed in NOTE.md. |
| **Output: per-manager lists on the page plus email drafts (copy, or `.eml` download)** | Her process ends with an email to each manager, so a ready draft is the shortest path to "sent". The `.eml` opens as an unsent draft in Outlook or Apple Mail. | The page doesn't send the emails itself; she still clicks Send. |
| **Rules in a JSON file, checked when loaded** | The thresholds are my guesses until the customer confirms them, and other customers will differ. | The settings panel only edits thresholds and emails, not status names. |
| **"Stuck" means strictly more than N days** | Matches the customer's wording, "more than a week". | — |
| **2 days for Assessment Completed, 3 for Interview Requested** | These are the two cases the customer named, and they need faster action than "a week". | My guess; listed as a customer question. |
| **When two rows for one job disagree, the latest Status Date wins** | The most recent change is most likely the current state. Every case is shown in the data report with both rows. | In the sample, Tara Reyes goes from "Offer Sent" to "New candidate", which may be a re-application. I flag it rather than guess. |
| **Same person, different jobs: keep every application, linked** | Each job may have a different manager who needs to act. The link stops two managers calling the same person unknowingly. | — |
| **Missing manager goes to "Unassigned"; missing date goes to "No status date"** | Never guess and never drop a row. Both are visible and counted. | — |
| **Month-first or day-first decided per file from its own dates** | `11/18/2026` proves month-first. A file with no clue falls back to the setting and says so. | A file mixing both orders gets a warning, and some ambiguous dates may be read the wrong way. |
| **Days count to an editable "as of" date, defaulting to today** | Keeps old exports and tests repeatable. Warns if the newest date in the file is over 14 days old. | — |
| **No AI at runtime** | Date arithmetic must give the same answer every time and be testable. No API key, and no applicant data sent to a model. | Can't interpret free-text notes. The export has none. |
| **Next.js rather than a plain script** | Deployable at a URL, and the server side is ready for scheduled runs and sending emails later. | A heavier install than a single script. `npm ci && npm run dev` still takes a few minutes. |
| **Built with a parallel agent** | I built the engine and tests while a second agent built the page against the shared `types.ts`. | I reviewed its work and fixed number formatting found by the browser tests. |

## 13 Dec 2026, drafts straight into Gmail

| Decision | Why | What I gave up |
|---|---|---|
| **"Open in Gmail" on every manager's tab** | The office manager uses Gmail, and Gmail can't open `.eml` files. A compose link opens Gmail with To, Subject and body filled in, and Gmail saves it as a draft. It needs no setup and no sign-in. | One tab per manager. If an email is too long for a link (over 6,000 characters), the body is copied for her to paste instead. |
| **"Create all drafts in Gmail", only when a Google client ID is set** | One click saves every manager's draft in her Drafts folder through the Gmail API, straight from her browser. Our server still never sees applicant data. | Someone must create a Google OAuth client. The `gmail.compose` permission is *restricted* by Google: fine for an Internal Workspace app or 100 test users, but public use needs Google's verification. |
| **Drafts only, never send** | She still reviews each email and clicks Send. Same as before. | No fully automatic Monday run yet. That is NOTE.md item 3. |
