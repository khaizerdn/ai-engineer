# Definition of "done"

Written before any code.

## The real problem

Every Monday the office manager spends about two hours on three steps:

1. Finding the candidates who are waiting on the company.
2. Working out who each one belongs to.
3. Emailing each hiring manager their list.

The goal is to cut that to a few minutes: drop in the export, check the lists, send the emails.

## What "stuck" means

A candidate is **stuck** when the next step is ours (the company's), and it has not happened within a set number of days of the **Status Date**.

| Status | Stuck when waiting more than | Why it matters | Suggested next action |
|---|---|---|---|
| Assessment Completed | 2 days | Finished the assessment, nobody has called | Call the candidate and invite them to interview |
| Interview Requested | 3 days | Invited to interview, never booked | Call or text to book a time |
| New candidate | 7 days | Application not reviewed | Review the application: send the assessment or decline |
| Send Assessment | 7 days | Assessment not sent, or not done | Check it was sent, then remind the candidate or close |
| Interview Scheduled | 7 days | No result recorded after the interview | Record the outcome: offer, next round or decline |
| Offer Sent | 7 days | No answer to the offer | Call the candidate for a decision |
| Rejected (also Hired, Withdrawn) | never | Closed | None |
| Any status not listed above | 7 days | Same "more than a week" rule, and the tool flags the unknown status | Check the candidate in Discovered |

- **Days waiting** = the "as of" date minus the Status Date, in calendar days. The "as of" date defaults to today and can be changed.
- The 7-day rule comes from the customer ("sitting in one status for more than a week"). The 2-day and 3-day rules are my proposal. All thresholds live in one rules file, so they are easy to change.

## Done means

1. The office manager opens a web page, drops in the weekly CSV export, and gets one list per hiring manager. Each list shows every stuck candidate, why they are stuck, how many days they have waited, and the next action.
2. Each list comes with an email draft that is ready to open in Gmail and send, and the list itself can be downloaded as a single web page (with the same filters) to attach.
3. **Nothing is dropped silently.** Every row ends up in exactly one place:
   - a hiring manager's list
   - the "not stuck" count
   - the "Unassigned" list (no hiring manager)
   - "needs a date" (no readable Status Date)
   - the data report, as a merged duplicate or an unusable row.

   A reconciliation line proves the numbers add up.
4. Messy input is handled and explained in plain English:
   - missing hiring manager or date
   - mixed date formats
   - duplicate rows and the same person on two jobs
   - columns in a different order, or extra columns
   - an empty file, a wrong file type and a 10,000+ row file
5. The CSV never leaves the user's computer. It is processed in the browser.
6. Automated tests cover each messy case, and the app runs from the README in under 10 minutes.

## Questions I would ask the customer

1. Is **Status Date** the day the status last changed? For "Interview Scheduled", could it be the interview day instead?
2. Does **Send Assessment** mean "we need to send it" or "we sent it, waiting for the candidate"?
3. Who owns the **Electrician** candidates? None of them has a hiring manager in the export.
4. **Calendar days or working days?** Are 2 and 3 days right for "nobody called" and "never booked"?
5. Where do the hiring managers' **email addresses** come from? The export has only their names (the Email column is the candidate's). Can the Discovered export include a **Hiring Manager Email** column? Then the To: line could be filled in for her instead of typed each week.
6. Is the export **last week's applicants only**, or everyone still open? Someone stuck for a month may not be in a "last week" export at all.
7. When the same candidate appears twice for the same job with different statuses, which one is right? The most recent date is my assumption.
8. Should **Offer Sent** with no answer count as stuck, and after how long?
