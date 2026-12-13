/**
 * The recorded end-to-end walkthrough, defined before it runs.
 *
 * Each entry says what one test is about, which line of the exercise brief it covers, what file
 * goes in, and what has to be true for it to pass. The same text is used in three places, so
 * they can never disagree:
 *   - the title card shown in the recording before the test starts,
 *   - the "passed" card shown after every check in the test has passed,
 *   - evidence/TEST_PLAN.md (scripts/write-test-plan.ts).
 *
 * Days are counted up to Mon 30 Nov 2026, the day the sample was exported, so the numbers
 * below never change with the real date.
 */

export interface PlannedTest {
  id: string;
  title: string;
  /** What the test is about, in one or two plain sentences. */
  about: string;
  /** The requirement in the exercise brief this test covers, quoted or closely paraphrased. */
  requirement: string;
  /** The file loaded, or what the user starts from. */
  input: string;
  /** What has to be true for the test to pass. Each one is checked by the test. */
  checks: string[];
}

export const AS_OF = "2026-11-30T12:00:00";
export const AS_OF_TEXT = "Mon 30 Nov 2026";

export const PLAN: PlannedTest[] = [
  {
    id: "sample-lists",
    title: "The sample export becomes one list per hiring manager",
    about:
      "Loads the customer's sample file and checks every hiring manager gets their own list of stuck candidates, with the reason, the days waited and the next action.",
    requirement:
      "Output: one list per hiring manager, showing each stuck candidate, why they are stuck, how many days they have been stuck, and the suggested next action.",
    input: "samples/sample_export.csv (47 rows), via Try the sample file",
    checks: [
      "All 47 rows are accounted for: About this file says \"47 rows: 44 candidates · 3 duplicate rows merged\" and \"Every row accounted for\"",
      "21 candidates are stuck, and they are listed first",
      "Dana Wu's list: 12 stuck; Kai Lopez first, Interview Scheduled, 20 days",
      "Kai Lopez's row says why (No result recorded since the interview was booked) and what to do (Record the outcome: offer, next round or decline)",
      "Mike Torres's list: 4 stuck",
      "Unassigned (Electrician jobs with no hiring manager): 5 stuck",
      "Clicking a candidate opens everything about them",
    ],
  },
  {
    id: "rules",
    title: "The \"stuck\" rules, and changing them",
    about:
      "Checks the rules written in DEFINITION_OF_DONE.md are the ones applied, including the edge of each time limit, and that the office manager can change a limit in Settings.",
    requirement: "Rules: you decide what \"stuck\" means, starting from the customer's message. Write your definition down before you build.",
    input: "samples/sample_export.csv",
    checks: [
      "Assessment Completed is stuck after more than 2 days: Lena Smith (3 days) is stuck, Pia Kim (2 days) is within limit",
      "Interview Requested is stuck after more than 3 days: Kai Brown (19 days) is stuck",
      "Rejected candidates are never stuck: 4 are closed, none of them in the stuck list",
      "Settings: raising Assessment Completed to 3 days moves Lena Smith out of stuck (21 becomes 20)",
      "Reset puts the limit back to 2 days (20 becomes 21 again)",
    ],
  },
  {
    id: "gmail",
    title: "An email ready to send to a hiring manager",
    about:
      "Picks Dana Wu and clicks Send in Gmail. Checks the Gmail compose window gets the right subject and summary, and that her list downloads at the same moment to attach.",
    requirement: "...produces each hiring manager's \"stuck candidates\" list, ready to send. Output can be an email draft...",
    input: "samples/sample_export.csv, hiring manager Dana Wu",
    checks: [
      "Send in Gmail stays disabled until a hiring manager is picked",
      "Gmail opens with the subject \"Stuck candidates – Mon 30 Nov 2026\"",
      "The email starts \"Hi Dana,\" and counts her candidates: 12 stuck (longest wait 20 days), 2 with no status date, 5 within limit, 1 closed",
      "No candidate is named in the email body (the list is the attachment)",
      "Her list downloads at the same time as \"Candidates - Dana Wu - 2026-11-30.html\"",
    ],
  },
  {
    id: "export-page",
    title: "The downloaded page to attach",
    about:
      "Downloads Dana Wu's stuck list as a web page, then opens the file straight from disk (no server) to check it holds the list and still works.",
    requirement: "Output can be an email draft, an HTML page or a file.",
    input: "samples/sample_export.csv, Dana Wu, filter Stuck",
    checks: [
      "The file is named \"Stuck candidates - Dana Wu - 2026-11-30.html\"",
      "Opened from disk, it shows Dana Wu's 12 stuck candidates",
      "Its filters still work: All shows her 20 candidates",
      "It has no app buttons (Send in Gmail, Settings, Load another file)",
    ],
  },
  {
    id: "search-filters",
    title: "Search and filters",
    about: "Checks the office manager can narrow the table by manager, by type and by typing a word.",
    requirement: "Supporting feature: checking each list before sending it.",
    input: "samples/sample_export.csv",
    checks: [
      "Searching \"lopez\" shows 6 candidates; \"lopez office\" shows only Kai Lopez",
      "A search with no match says so instead of showing an empty table",
      "Mike Torres + No status date shows his 2 candidates with no date",
      "Mike Torres + Closed shows his 3 rejected candidates",
    ],
  },
  {
    id: "blank-fields",
    title: "Messy file: missing or blank fields",
    about:
      "Loads a file with a missing hiring manager, a missing date, a blank status, an unknown status, a manager name typed differently, blank rows and a short row.",
    requirement: "Robust: missing or blank fields (no hiring manager, no status date).",
    input: "samples/messy/blank_fields.csv (9 rows)",
    checks: [
      "The page loads without an error and lists 6 candidates",
      "About this file explains the 3 rows not in the table: 2 blank rows skipped, and row 4 (no name or email) left out",
      "Details lists every note the tool made about the file, including row 4 and the unknown status",
      "Ana Smith has no hiring manager, so she is under Unassigned: stuck, 10 days",
      "Quinn Santos has no status date, so she is under No status date instead of being dropped",
      "Tom Reed has a blank status: the 7-day rule applies (18 days) and Notes says \"No status in the file\"",
      "Cara Diaz has the status \"Phone Screen\": the 7-day rule applies and Notes says \"Status not recognised\"",
      "\"  dana wu \" and \"Dana Wu\" are one hiring manager, not two",
    ],
  },
  {
    id: "dates",
    title: "Messy file: dates in more than one format",
    about:
      "Loads a day-first file with text dates, an Excel day number, a timestamp, an impossible date, a future date and words instead of a date.",
    requirement: "Robust: dates in more than one format.",
    input: "samples/messy/day_first_and_odd_dates.csv (8 rows)",
    checks: [
      "18/11/2026 tells the tool the file is day-first, so 03/11/2026 is read as 3 Nov (27 days), not 11 Mar",
      "\"November 20, 2026\" and the Excel day number 46346 are both read as Fri 20 Nov 2026 (10 days)",
      "A timestamp, 2026-11-25T14:30:00Z, is read as Wed 25 Nov 2026",
      "\"next Tuesday\" and 31/02/2026 go under No status date, with the note \"Status date not readable\"",
      "2026-12-25 goes under No status date, with the note \"Status date is in the future\"",
    ],
  },
  {
    id: "european",
    title: "Messy file: a European Excel export",
    about: "Loads a file saved by European Excel: semicolons between columns, accented names and dates written 20.11.2026.",
    requirement: "Robust: dates in more than one format; real exports are messy.",
    input: "samples/messy/semicolon_excel_europe.csv",
    checks: [
      "The semicolon-separated columns are read correctly",
      "Accented names show correctly: Zoë Müller, René Duval",
      "20.11.2026 is read as Fri 20 Nov 2026: Zoë Müller stuck for 10 days",
      "14.11.2026 is read as Sat 14 Nov 2026: René Duval stuck for 16 days",
    ],
  },
  {
    id: "duplicates",
    title: "Messy file: duplicates and one person on two jobs",
    about:
      "Loads a file with an exact duplicate, two rows for one job that disagree, and one person who applied for two jobs with different managers.",
    requirement: "Robust: duplicate candidates and the same person applying to two jobs.",
    input: "samples/messy/duplicates.csv (6 rows)",
    checks: [
      "6 rows become 4 candidates, and About this file says \"2 duplicate rows merged\"",
      "Hana Lee's two identical rows (email in different capitals) show once, with the note \"Merged with row 3\"",
      "Tara Reyes's two rows disagree: the newest (Offer Sent, Tue 24 Nov 2026) is kept, with the note \"Merged with row 5\"",
      "Lena Lee applied for two jobs: both are listed, each under its own manager",
      "Each of Lena Lee's rows shows the other job in the Also applied column",
    ],
  },
  {
    id: "columns",
    title: "Messy file: columns in another order, plus extra columns",
    about: "Loads a file whose columns are shuffled and that has two columns the tool has never seen (Source and Notes).",
    requirement: "Robust: columns in a different order, or an extra column the tool has never seen.",
    input: "samples/messy/shuffled_and_extra_columns.csv (4 rows)",
    checks: [
      "All 4 candidates are listed, each value in the right column",
      "Omar Patel: Dana Wu, Assessment Completed, Thu 19 Nov 2026, stuck 11 days",
      "\"Lopez, Kai\" (a comma inside the name) stays one name: Mike Torres, Plumber, stuck 10 days",
      "Jade Lee (Rejected) is under Closed",
      "The extra columns do not appear in the table and do not break anything",
      "About this file names the columns not used: \"Source\", \"Notes\"",
    ],
  },
  {
    id: "empty",
    title: "Messy file: an empty file and a file with only headers",
    about: "Loads a 0-byte file, then a file with the header row and no candidates.",
    requirement: "Robust: an empty file.",
    input: "samples/messy/empty.csv, then samples/messy/header_only.csv",
    checks: [
      "The empty file shows \"Nothing to send this week\", not an error or a blank screen",
      "The header-only file shows \"Nothing to send this week\" too",
    ],
  },
  {
    id: "wrong-file",
    title: "The wrong file: an Excel file, and an export with a column missing",
    about: "Loads an .xlsx file, then a CSV with no Status column, and checks each gets a plain-English explanation of what to do.",
    requirement: "Robust: cope with, and tell the user about, messy input, without crashing.",
    input: "samples/messy/not_a_csv.xlsx, then samples/messy/missing_status_column.csv",
    checks: [
      "The Excel file is refused with \"This isn't a CSV file\" and how to save it as CSV",
      "Choose another file goes back to the start",
      "The file with no Status column says \"Some columns are missing\" and names Status",
    ],
  },
  {
    id: "large",
    title: "A very large file: 12,000 rows",
    about: "Loads a generated export with 12,000 rows and checks it is fast and stays usable.",
    requirement: "Robust: a very large file (10,000+ rows).",
    input: "samples/large_12000.csv (12,000 rows)",
    checks: [
      "The results appear in under 10 seconds",
      "About this file says \"12,000 rows: 11,610 candidates · 390 duplicate rows merged\"; 7,941 are stuck",
      "The table shows the first 100 rows, with a button to show all of them",
      "Picking a hiring manager narrows the list: Priya Shah has 3,349 candidates, 2,305 stuck",
      "Searching still works on the full file",
    ],
  },
];

export function planFor(id: string): { test: PlannedTest; index: number } {
  const index = PLAN.findIndex((t) => t.id === id);
  if (index < 0) throw new Error(`No planned test "${id}"`);
  return { test: PLAN[index], index };
}
