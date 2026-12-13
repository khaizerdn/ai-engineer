# End-to-end test plan

Each test is defined here before it runs. The recorded walkthrough shows the same text on a card before the
test starts, then a green card only when every check below has passed.

- **Run it:** `npm run test:walkthrough` (production build, Chromium, about 5 minutes).
- **Recording:** `evidence/recording/e2e-walkthrough.webm` (opens in any browser).
- **Output:** `evidence/walkthrough-tests.txt`.
- **Days are counted up to Mon 30 Nov 2026**, the day the sample was exported, so the numbers never change.

| # | Test | Requirement in the brief |
|---|---|---|
| 1 | [The sample export becomes one list per hiring manager](#1-the-sample-export-becomes-one-list-per-hiring-manager) | Output: one list per hiring manager, showing each stuck candidate, why they are stuck, how many days they have been stuck, and the suggested next action. |
| 2 | [The "stuck" rules, and changing them](#2-the-stuck-rules-and-changing-them) | Rules: you decide what "stuck" means, starting from the customer's message. Write your definition down before you build. |
| 3 | [An email ready to send to a hiring manager](#3-an-email-ready-to-send-to-a-hiring-manager) | ...produces each hiring manager's "stuck candidates" list, ready to send. Output can be an email draft... |
| 4 | [The downloaded page to attach](#4-the-downloaded-page-to-attach) | Output can be an email draft, an HTML page or a file. |
| 5 | [Search and filters](#5-search-and-filters) | Supporting feature: checking each list before sending it. |
| 6 | [Messy file: missing or blank fields](#6-messy-file-missing-or-blank-fields) | Robust: missing or blank fields (no hiring manager, no status date). |
| 7 | [Messy file: dates in more than one format](#7-messy-file-dates-in-more-than-one-format) | Robust: dates in more than one format. |
| 8 | [Messy file: a European Excel export](#8-messy-file-a-european-excel-export) | Robust: dates in more than one format; real exports are messy. |
| 9 | [Messy file: duplicates and one person on two jobs](#9-messy-file-duplicates-and-one-person-on-two-jobs) | Robust: duplicate candidates and the same person applying to two jobs. |
| 10 | [Messy file: columns in another order, plus extra columns](#10-messy-file-columns-in-another-order-plus-extra-columns) | Robust: columns in a different order, or an extra column the tool has never seen. |
| 11 | [Messy file: an empty file and a file with only headers](#11-messy-file-an-empty-file-and-a-file-with-only-headers) | Robust: an empty file. |
| 12 | [The wrong file: an Excel file, and an export with a column missing](#12-the-wrong-file-an-excel-file-and-an-export-with-a-column-missing) | Robust: cope with, and tell the user about, messy input, without crashing. |
| 13 | [A very large file: 12,000 rows](#13-a-very-large-file-12000-rows) | Robust: a very large file (10,000+ rows). |

## 1. The sample export becomes one list per hiring manager

Loads the customer's sample file and checks every hiring manager gets their own list of stuck candidates, with the reason, the days waited and the next action.

- **Requirement:** Output: one list per hiring manager, showing each stuck candidate, why they are stuck, how many days they have been stuck, and the suggested next action.
- **Input:** samples/sample_export.csv (47 rows), via Try the sample file

**To pass, all of these must be true:**

- [ ] All 47 rows are accounted for: About this file says "47 rows: 44 candidates · 3 duplicate rows merged" and "Every row accounted for"
- [ ] 21 candidates are stuck, and they are listed first
- [ ] Dana Wu's list: 12 stuck; Kai Lopez first, Interview Scheduled, 20 days
- [ ] Kai Lopez's row says why (No result recorded since the interview was booked) and what to do (Record the outcome: offer, next round or decline)
- [ ] Mike Torres's list: 4 stuck
- [ ] Unassigned (Electrician jobs with no hiring manager): 5 stuck
- [ ] Clicking a candidate opens everything about them

## 2. The "stuck" rules, and changing them

Checks the rules written in DEFINITION_OF_DONE.md are the ones applied, including the edge of each time limit, and that the office manager can change a limit in Settings.

- **Requirement:** Rules: you decide what "stuck" means, starting from the customer's message. Write your definition down before you build.
- **Input:** samples/sample_export.csv

**To pass, all of these must be true:**

- [ ] Assessment Completed is stuck after more than 2 days: Lena Smith (3 days) is stuck, Pia Kim (2 days) is within limit
- [ ] Interview Requested is stuck after more than 3 days: Kai Brown (19 days) is stuck
- [ ] Rejected candidates are never stuck: 4 are closed, none of them in the stuck list
- [ ] Settings: raising Assessment Completed to 3 days moves Lena Smith out of stuck (21 becomes 20)
- [ ] Reset puts the limit back to 2 days (20 becomes 21 again)

## 3. An email ready to send to a hiring manager

Picks Dana Wu and clicks Send in Gmail. Checks the Gmail compose window gets the right subject and summary, and that her list downloads at the same moment to attach.

- **Requirement:** ...produces each hiring manager's "stuck candidates" list, ready to send. Output can be an email draft...
- **Input:** samples/sample_export.csv, hiring manager Dana Wu

**To pass, all of these must be true:**

- [ ] Send in Gmail stays disabled until a hiring manager is picked
- [ ] Gmail opens with the subject "Stuck candidates – Mon 30 Nov 2026"
- [ ] The email starts "Hi Dana," and counts her candidates: 12 stuck (longest wait 20 days), 2 with no status date, 5 within limit, 1 closed
- [ ] No candidate is named in the email body (the list is the attachment)
- [ ] Her list downloads at the same time as "Candidates - Dana Wu - 2026-11-30.html"

## 4. The downloaded page to attach

Downloads Dana Wu's stuck list as a web page, then opens the file straight from disk (no server) to check it holds the list and still works.

- **Requirement:** Output can be an email draft, an HTML page or a file.
- **Input:** samples/sample_export.csv, Dana Wu, filter Stuck

**To pass, all of these must be true:**

- [ ] The file is named "Stuck candidates - Dana Wu - 2026-11-30.html"
- [ ] Opened from disk, it shows Dana Wu's 12 stuck candidates
- [ ] Its filters still work: All shows her 20 candidates
- [ ] It has no app buttons (Send in Gmail, Settings, Load another file)

## 5. Search and filters

Checks the office manager can narrow the table by manager, by type and by typing a word.

- **Requirement:** Supporting feature: checking each list before sending it.
- **Input:** samples/sample_export.csv

**To pass, all of these must be true:**

- [ ] Searching "lopez" shows 6 candidates; "lopez office" shows only Kai Lopez
- [ ] A search with no match says so instead of showing an empty table
- [ ] Mike Torres + No status date shows his 2 candidates with no date
- [ ] Mike Torres + Closed shows his 3 rejected candidates

## 6. Messy file: missing or blank fields

Loads a file with a missing hiring manager, a missing date, a blank status, an unknown status, a manager name typed differently, blank rows and a short row.

- **Requirement:** Robust: missing or blank fields (no hiring manager, no status date).
- **Input:** samples/messy/blank_fields.csv (9 rows)

**To pass, all of these must be true:**

- [ ] The page loads without an error and lists 6 candidates
- [ ] About this file explains the 3 rows not in the table: 2 blank rows skipped, and row 4 (no name or email) left out
- [ ] Details lists every note the tool made about the file, including row 4 and the unknown status
- [ ] Ana Smith has no hiring manager, so she is under Unassigned: stuck, 10 days
- [ ] Quinn Santos has no status date, so she is under No status date instead of being dropped
- [ ] Tom Reed has a blank status: the 7-day rule applies (18 days) and Notes says "No status in the file"
- [ ] Cara Diaz has the status "Phone Screen": the 7-day rule applies and Notes says "Status not recognised"
- [ ] "  dana wu " and "Dana Wu" are one hiring manager, not two

## 7. Messy file: dates in more than one format

Loads a day-first file with text dates, an Excel day number, a timestamp, an impossible date, a future date and words instead of a date.

- **Requirement:** Robust: dates in more than one format.
- **Input:** samples/messy/day_first_and_odd_dates.csv (8 rows)

**To pass, all of these must be true:**

- [ ] 18/11/2026 tells the tool the file is day-first, so 03/11/2026 is read as 3 Nov (27 days), not 11 Mar
- [ ] "November 20, 2026" and the Excel day number 46346 are both read as Fri 20 Nov 2026 (10 days)
- [ ] A timestamp, 2026-11-25T14:30:00Z, is read as Wed 25 Nov 2026
- [ ] "next Tuesday" and 31/02/2026 go under No status date, with the note "Status date not readable"
- [ ] 2026-12-25 goes under No status date, with the note "Status date is in the future"

## 8. Messy file: a European Excel export

Loads a file saved by European Excel: semicolons between columns, accented names and dates written 20.11.2026.

- **Requirement:** Robust: dates in more than one format; real exports are messy.
- **Input:** samples/messy/semicolon_excel_europe.csv

**To pass, all of these must be true:**

- [ ] The semicolon-separated columns are read correctly
- [ ] Accented names show correctly: Zoë Müller, René Duval
- [ ] 20.11.2026 is read as Fri 20 Nov 2026: Zoë Müller stuck for 10 days
- [ ] 14.11.2026 is read as Sat 14 Nov 2026: René Duval stuck for 16 days

## 9. Messy file: duplicates and one person on two jobs

Loads a file with an exact duplicate, two rows for one job that disagree, and one person who applied for two jobs with different managers.

- **Requirement:** Robust: duplicate candidates and the same person applying to two jobs.
- **Input:** samples/messy/duplicates.csv (6 rows)

**To pass, all of these must be true:**

- [ ] 6 rows become 4 candidates, and About this file says "2 duplicate rows merged"
- [ ] Hana Lee's two identical rows (email in different capitals) show once, with the note "Merged with row 3"
- [ ] Tara Reyes's two rows disagree: the newest (Offer Sent, Tue 24 Nov 2026) is kept, with the note "Merged with row 5"
- [ ] Lena Lee applied for two jobs: both are listed, each under its own manager
- [ ] Each of Lena Lee's rows shows the other job in the Also applied column

## 10. Messy file: columns in another order, plus extra columns

Loads a file whose columns are shuffled and that has two columns the tool has never seen (Source and Notes).

- **Requirement:** Robust: columns in a different order, or an extra column the tool has never seen.
- **Input:** samples/messy/shuffled_and_extra_columns.csv (4 rows)

**To pass, all of these must be true:**

- [ ] All 4 candidates are listed, each value in the right column
- [ ] Omar Patel: Dana Wu, Assessment Completed, Thu 19 Nov 2026, stuck 11 days
- [ ] "Lopez, Kai" (a comma inside the name) stays one name: Mike Torres, Plumber, stuck 10 days
- [ ] Jade Lee (Rejected) is under Closed
- [ ] The extra columns do not appear in the table and do not break anything
- [ ] About this file names the columns not used: "Source", "Notes"

## 11. Messy file: an empty file and a file with only headers

Loads a 0-byte file, then a file with the header row and no candidates.

- **Requirement:** Robust: an empty file.
- **Input:** samples/messy/empty.csv, then samples/messy/header_only.csv

**To pass, all of these must be true:**

- [ ] The empty file shows "Nothing to send this week", not an error or a blank screen
- [ ] The header-only file shows "Nothing to send this week" too

## 12. The wrong file: an Excel file, and an export with a column missing

Loads an .xlsx file, then a CSV with no Status column, and checks each gets a plain-English explanation of what to do.

- **Requirement:** Robust: cope with, and tell the user about, messy input, without crashing.
- **Input:** samples/messy/not_a_csv.xlsx, then samples/messy/missing_status_column.csv

**To pass, all of these must be true:**

- [ ] The Excel file is refused with "This isn't a CSV file" and how to save it as CSV
- [ ] Choose another file goes back to the start
- [ ] The file with no Status column says "Some columns are missing" and names Status

## 13. A very large file: 12,000 rows

Loads a generated export with 12,000 rows and checks it is fast and stays usable.

- **Requirement:** Robust: a very large file (10,000+ rows).
- **Input:** samples/large_12000.csv (12,000 rows)

**To pass, all of these must be true:**

- [ ] The results appear in under 10 seconds
- [ ] About this file says "12,000 rows: 11,610 candidates · 390 duplicate rows merged"; 7,941 are stuck
- [ ] The table shows the first 100 rows, with a button to show all of them
- [ ] Picking a hiring manager narrows the list: Priya Shah has 3,349 candidates, 2,305 stuck
- [ ] Searching still works on the full file
