# Stuck candidates

Turn the weekly applicant export from Discovered into each hiring manager's list of stuck candidates, with an email ready to send.

**Live page:** https://ai-engineer-lemon.vercel.app

![Results for the sample file](evidence/screenshots/02-sample-all.png)

## What to submit

| # | Item from the exercise | Where it is |
|---|---|---|
| 1 | **The result:** code and a README that says how to run it | This repository. [Run it locally](#for-reviewers-run-it-locally-about-3-minutes) |
| 2 | **Definition of "done"** and questions for the customer | [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md) |
| 3 | **Evidence I checked my own work** | [evidence/](evidence/): [unit tests](evidence/unit-tests.txt), [browser tests](evidence/browser-tests.txt), [screenshots](evidence/screenshots/) of normal and messy input |
| 4 | **Raw agent session logs** | [agent-logs/](agent-logs/) |
| 5 | **Short note:** what I'd build next, and what's reusable | [NOTE.md](NOTE.md) |
| 6 | **Setup video,** GitHub and website | [Watch the setup video](https://drive.google.com/file/d/1L2DMs5EspQ6jRSFL1UppmfLVMY2yeWfr/view?usp=sharing) (Google Drive, 8:53). GitHub and website: [Setup video and links](#setup-video-and-links) |

---

## For the office manager: your Monday routine

The numbers on the pictures match the steps below.

1. In Discovered, export last week's applicants as a **CSV** file.

   ![The weekly export from Discovered, a CSV file with one row per applicant](docs/images/monday-1-export.png)

2. Open the Stuck candidates page and drag the file onto it, or click **Choose CSV file**.

   ![The start page: drag the CSV onto the box, or click Choose CSV file](docs/images/monday-2-upload.png)

3. The table opens on every candidate in the file, stuck ones first. The buttons above it filter what you see: **All** (the default), **Stuck**, **No status date**, **Within limit** and **Closed**, and the **Hiring manager** dropdown narrows it to one manager. The search box under them finds candidates by anything in their row (name, email, job, status, next action…); every word typed must match. The search only changes what you see: emails and downloads still cover the manager and filter you picked.

   ![The results screen: the filters, the search box, and stuck candidates at the top of the table](docs/images/monday-3-results.png)

4. Pick each hiring manager from the **Hiring manager** dropdown.

   ![The Hiring manager dropdown open: All managers, Dana Wu, Mike Torres, Unassigned](docs/images/monday-4-manager.png)

   For each one:
   - Check the table. Each row is one candidate: job, status, how many days they have waited, the next action and why.

     ![Dana Wu's candidates, with Download page and Send in Gmail](docs/images/monday-4-send.png)

   - Click **Send in Gmail**. Gmail opens a new email with a short subject ("Stuck candidates – Mon 30 Nov 2026") and a summary already written: how many candidates are stuck (and the longest wait), how many have no status date, are within their limit or are closed, and what the stuck ones are waiting at. No candidate is named in the email.

     ![The email Gmail opens with: subject and summary written, the downloaded page to attach](docs/images/monday-4-email.png)

   - The list itself downloads as a web page at the same moment. Drag it from your downloads into the email, type the manager's address, check it and click Send. Until you do, Gmail keeps it in your Drafts. This is what the manager sees when they open it:

     ![The downloaded page for Dana Wu: the same filters and table, without the buttons](docs/images/monday-4-page.png)

   - Want the summary to cover only the stuck candidates? Click **Stuck** before **Send in Gmail**: it counts exactly what the table shows.
   - With the optional Gmail setup below, the email is saved as a Gmail draft with a proper table for each section.
   - **Download page** saves this screen as one web page (`.html`) for the manager you picked (or everyone, with **All managers**). It is the same screen, not a copy of it: the same filters, table and candidate details, without the buttons. It opens in any browser, works offline, and opens where you were.
   - If the page shows **Create all drafts in Gmail** above the table, one click saves every manager's email in your Gmail Drafts at once (see the optional setup below).

5. Pick **Unassigned** from the dropdown. These candidates have no hiring manager in Discovered, so handle them yourself or forward them.

   ![The Unassigned list: candidates with no hiring manager](docs/images/monday-5-unassigned.png)

6. The **About this file** line above the table says what happened to every row, for example "9 rows: 6 candidates · 2 blank rows skipped · 1 row with no name or email left out (row 4)". "Every row accounted for" means nothing went missing.

   ![The About this file line and the Details link](docs/images/monday-6-about.png)

   **Details** lists every note about the file, with the row numbers to look at in the spreadsheet.

   ![The Details window: each note, what the page did about it, and the spreadsheet row](docs/images/monday-6-details.png)

7. The **Notes** column flags odd rows: a status the page doesn't recognise, a date it can't read, or duplicate rows merged into one. The gear icon opens **Settings**; the upload icon loads another file.

   ![An odd row flagged, and the Settings and Load another file icons](docs/images/monday-7-flags.png)

   In **Settings** you can change how many days each status may wait before it counts as stuck.

   ![Settings: the number of days before each status counts as stuck](docs/images/monday-7-settings.png)

**Your file stays on your computer.** The page reads it in your browser. Nothing is uploaded or saved anywhere else. The emails go only to your own Gmail, and only when you click a Gmail button.

### Optional: drafts saved straight to Gmail

Done once by whoever deploys the page. It makes **Send in Gmail** save the formatted email as a draft with the page attached (any number of candidates), and adds **Create all drafts in Gmail**: one click saves a draft for every manager, each with their own page attached. Without it, everything still works: **Send in Gmail** opens the summary as plain text and downloads the page for you to drag in, because a Gmail link can't carry a file.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Gmail API**.
2. Set up the **OAuth consent screen**. Use **Internal** if the office manager is on the company's Google Workspace. Otherwise use **External** in testing mode and add her Gmail address as a test user.
3. Create an **OAuth client ID** of type **Web application**. Under **Authorized JavaScript origins**, add the page's address (for example `https://your-app.vercel.app`, and `http://localhost:3000` for local use).
4. Set `NEXT_PUBLIC_GOOGLE_CLIENT_ID` to that client ID (in Vercel's environment variables, or in `.env.local`; see [.env.example](.env.example)) and redeploy. The value is read at build time.

The first click asks her to sign in with Google and allow "create drafts". The page asks only for permission to compose, can't read her inbox, and keeps the permission in memory until the tab is closed. Google treats this permission as *restricted*: it is fine for an Internal app or up to 100 test users, but offering it to the public needs Google's app verification.

### What counts as "stuck"

| Status | Stuck after waiting more than | Next step suggested |
|---|---|---|
| Assessment Completed | 2 days | Call the candidate and invite them to interview |
| Interview Requested | 3 days | Call or text to book a time |
| New candidate, Send Assessment, Interview Scheduled, Offer Sent | 7 days | Depends on the status |
| Rejected, Hired, Withdrawn | never | None |

"Days waiting" counts calendar days from the **Status Date** to the date at the top of the page (today, unless you change it). You can change any of these limits in **Settings**. The full reasoning is in [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md).

### When something looks wrong

| You see | What it means |
|---|---|
| "This isn't a CSV file" | You loaded an Excel file. In Excel use File > Save As > "CSV UTF-8", or export again from Discovered as CSV. |
| "Some columns are missing" | The file has no Status or Status Date column, so it isn't the applicant export. Export again. |
| A candidate under "No status date" | Their Status Date is blank or can't be read. Check them in Discovered. |
| "Nothing to send this week" | Nobody is stuck, or the file was empty. |
| "row with no name or email left out" in About this file | That row has neither a candidate name nor an email, so it can't be listed. Check that row number in the spreadsheet. |
| "Some rows may be missing: check the file by hand" | The row counts don't add up. This should never happen: check this week's file by hand and tell us. |

---

## For reviewers: run it locally (about 3 minutes)

You need **Node.js 22 or later** (`node -v` to check). Then:

```bash
git clone <this repo> stuck-candidates
cd stuck-candidates
npm ci
npm run dev
```

Open http://localhost:3000 and click **Try the sample file**. Days waiting are always counted up to today. The sample was exported on Monday 30 Nov 2026, so most of its candidates show as stuck.

Other files to try are in [samples/messy/](samples/messy/), plus [samples/large_12000.csv](samples/large_12000.csv) for size.

### Tests

```bash
npm test                      # 104 engine tests: sample results, messy cases, email, exported page and spreadsheet
npx playwright install chromium
npm run test:e2e              # 10 browser tests on a production build; saves screenshots to evidence/
npm run test:walkthrough      # 13 recorded end-to-end tests, one per required feature (about 6 minutes)
```

The recorded walkthrough checks every requirement in the brief, with the sample file and with each messy file. Each test is defined in [evidence/TEST_PLAN.md](evidence/TEST_PLAN.md) before it runs. The recording shows the same definition on a card before the test starts, and a green card only when every check passed: [evidence/recording/e2e-walkthrough.webm](evidence/recording/e2e-walkthrough.webm) (opens in any browser).

Saved output and screenshots are in [evidence/](evidence/).

### How it is built

- **Next.js 16 + TypeScript**, styled with Tailwind and shadcn/ui. Deployed on Vercel.
- **The rules engine is in [src/core/](src/core/)**: plain TypeScript with no React, so it can run on a server or on a schedule later.
  - It works as a pipeline: read the file > match columns > clean rows > merge duplicates > classify > group by manager.
  - Every stage reports what it found, and a final count proves that no row went missing.
- **The rules are in [src/rules/default.json](src/rules/default.json)**: thresholds, status names, next actions and column names. Another customer means another rules file, not new code.
- **No database, no login, no AI at runtime.** The results are repeatable, and applicant data never reaches our server. It leaves the browser only for the user's own Gmail, when they click.

Choices and trade-offs are in [DECISIONS.md](DECISIONS.md). What I would build next is in [NOTE.md](NOTE.md).

| Path | What it is |
|---|---|
| `src/core/reader.ts` | File type and encoding checks, CSV parsing, column matching |
| `src/core/normalize.ts` | Cleans cells, reads dates, decides month-first or day-first per file |
| `src/core/dedupe.ts` | Exact duplicates, disagreeing rows, same person on several jobs |
| `src/core/classify.ts` | Stuck or not, days waiting, grouping by manager |
| `src/core/email.ts` | Email text, Gmail compose links and Gmail API messages (with attachments) |
| `src/core/table.ts` | What each table column says, shared by the page and the spreadsheet |
| `src/lib/export-page.ts` | The downloadable page: the app's own results screen frozen into one `.html` file, with the page's live styles |
| `src/viewer/`, `scripts/build-viewer.mjs` | The page's script: the app's `ResultsView` bundled read-only into `public/export-viewer.js` (rebuilt by `npm run dev` and `npm run build`) |
| `src/core/xlsx.ts` | Small `.xlsx` writer: one sheet, text and numbers, no dependencies (no longer used by the page) |
| `src/lib/gmail.ts` | Google sign-in and saving drafts to Gmail, in the browser |
| `src/components/` | The page |
| `tests/core/`, `tests/e2e/` | Engine tests and browser tests |
| `samples/` | The sample export (typed from the PDF provided), messy test files, generator for large files |

> The sample was provided as a PDF printout, so `samples/sample_export.csv` was typed from it: 47 rows, checked by row count. If the original CSV differs, the tests in `tests/core/sample.test.ts` will show where.

## Setup video and links

- Setup video: https://drive.google.com/file/d/1L2DMs5EspQ6jRSFL1UppmfLVMY2yeWfr/view?usp=sharing
- GitHub: https://github.com/khaizerdn
- Website: https://khaizerdn.com
