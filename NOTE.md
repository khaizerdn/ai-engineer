# What I'd build next, and what's reusable

## Next, if this were a real customer

1. **Ask the eight questions** in [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md) before writing more code. Two of them could change the output:
   - Is "Send Assessment" waiting on us or on the candidate?
   - Who owns the Electrician candidates?
2. **Remove the export step.** Read candidates straight from Discovered's own data on a Monday-morning schedule, instead of the office manager downloading and uploading a spreadsheet.
3. **Send the emails, with her approval.** Partly done: drafts now land in her Gmail with one click. She types the address and subject herself for now. Next is filling those in from Discovered's user list and sending them all from a company address once she approves.
4. **Remember last week.** With stored history, the list can say "stuck for the third week running" and flag managers who never act. Escalation is where the real value is.
5. **Measure it.** Track how many stuck candidates get unstuck within a week of the email. That tells us whether the thresholds are right.

## What's reusable for the other 200 customers

- **The engine is customer-agnostic.** `src/core/` knows nothing about this company. Everything specific sits in one rules file:
  - status names and other spellings of them
  - thresholds and next actions
  - column names
  - the default date order.

  A new customer is a new rules file, checked automatically when it loads, with no code changes.
- **Stuck rules are a product feature, not a one-off.** Every customer has a pipeline, and every pipeline has candidates nobody is following up. Built into Discovered, this becomes a weekly "stuck candidates" digest with good defaults that each customer can adjust.
- **Messy-export handling is shared infrastructure.** Any CSV import, from any customer, benefits from the same pieces:
  - column matching
  - per-file date-order detection
  - duplicate merging
  - the "every row accounted for" report.
- **The reconciliation report builds trust.** Telling the user exactly what was skipped and why is what lets a busy person stop double-checking the tool. I would keep that pattern in every automation we ship to customers.
