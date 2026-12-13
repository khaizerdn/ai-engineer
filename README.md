# Stuck candidates

Turn the weekly applicant export from Discovered into each hiring manager's list of stuck candidates, with an email ready to send.

**Live page:** _(add the Vercel link here after deploying)_

![Results for the sample file](evidence/screenshots/02-sample-dana-wu.png)

---

## For the office manager: your Monday routine

1. In Discovered, export last week's applicants as a **CSV** file.
2. Open the Stuck candidates page and drag the file onto it, or click **Choose CSV file**.
3. Read the line at the top, for example: *"21 stuck candidates across 2 hiring managers."*
4. Click each hiring manager's tab. For each one:
   - Check the list. It shows who is stuck, why, how many days they have waited, and what to do next.
   - Click **Open in Gmail**. Gmail opens with the email already addressed and written. Check it and click Send. Until you do, Gmail keeps it in your Drafts.
   - Not on Gmail? Click **Copy email** and paste it into a new email, or click **Download draft** and open the file in Outlook or Apple Mail.
   - If the page shows **Create all drafts in Gmail** above the tabs, one click saves every manager's email in your Gmail Drafts at once (see the optional setup below).
5. Open the **Unassigned** tab. These candidates have no hiring manager in Discovered, so handle them yourself or forward them.
6. Glance at **About this file** at the bottom. It lists anything odd in the export (missing dates, duplicate rows, and so on) and what the page did about it.

**Your file stays on your computer.** The page reads it in your browser. Nothing is uploaded or saved anywhere else. The emails go only to your own Gmail, and only when you click a Gmail button.

### Once, the first time

Click **Settings** and type in each hiring manager's email address and your name. The page remembers them on this computer, so every email draft is addressed and signed for you after that.

### Optional: save all drafts to Gmail in one click

Done once by whoever deploys the page. Without it, everything still works and **Open in Gmail** is offered on each tab.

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

---

## For reviewers: run it locally (about 3 minutes)

You need **Node.js 22 or later** (`node -v` to check). Then:

```bash
git clone <this repo> stuck-candidates
cd stuck-candidates
npm ci
npm run dev
```

Open http://localhost:3000 and click **Try the sample file**. The sample was exported on Monday 30 Nov 2026, so the page counts days up to that date. Your own files count up to today.

Other files to try are in [samples/messy/](samples/messy/), plus [samples/large_12000.csv](samples/large_12000.csv) for size.

### Tests

```bash
npm test                      # 79 engine tests: sample results and every messy case
npx playwright install chromium
npm run test:e2e              # 7 browser tests on a production build; saves screenshots to evidence/
```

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
| `src/core/email.ts` | Email text, `.eml` draft files, Gmail compose links and Gmail API messages |
| `src/lib/gmail.ts` | Google sign-in and saving drafts to Gmail, in the browser |
| `src/components/` | The page |
| `tests/core/`, `tests/e2e/` | Engine tests and browser tests |
| `samples/` | The sample export (typed from the PDF provided), messy test files, generator for large files |

> The sample was provided as a PDF printout, so `samples/sample_export.csv` was typed from it: 47 rows, checked by row count. If the original CSV differs, the tests in `tests/core/sample.test.ts` will show where.
