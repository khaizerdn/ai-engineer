import { NEEDS_DATE_REASON } from "./classify";
import { dayToISO, formatDay } from "./dates";
import type { ClassifiedApplication, DayNumber, Verdict } from "./types";
import type { XlsxCell, XlsxSheet } from "./xlsx";

/**
 * What each column of the candidate table says. The page and the Excel download both use
 * these, so a manager's spreadsheet always matches what the office manager saw.
 */

export const TYPE_LABELS: Record<Verdict["kind"], string> = {
  stuck: "Stuck",
  needsDate: "No status date",
  waiting: "Within limit",
  closed: "Closed",
};

export function whyText(app: ClassifiedApplication): string {
  const v = app.verdict;
  if (v.kind === "stuck" || v.kind === "needsDate") return v.reason;
  if (v.kind === "waiting") return `Within the ${v.thresholdDays}-day limit`;
  return "Closed";
}

export function nextActionText(app: ClassifiedApplication): string {
  const v = app.verdict;
  return v.kind === "stuck" || v.kind === "needsDate" ? v.nextAction : "";
}

/** The Status Date, "Tue 10 Nov 2026"; the file's own text when it couldn't be read; "" when blank. */
export function statusDateText(app: ClassifiedApplication): string {
  return app.statusDate !== null ? formatDay(app.statusDate) : app.rawStatusDate.trim();
}

/** Assessment score as written in the file, "" when blank. */
export function scoreText(app: ClassifiedApplication): string {
  return app.score.trim();
}

export function notesText(app: ClassifiedApplication): string {
  const out: string[] = [];
  if (app.unknownStatus) out.push(app.status === "(no status)" ? "No status in the file" : "Status not recognised");
  if (app.statusDate === null && app.rawStatusDate.trim()) {
    const future = app.verdict.kind === "needsDate" && app.verdict.reason === NEEDS_DATE_REASON.future;
    out.push(future ? "Status date is in the future" : "Status date not readable");
  }
  if (app.mergedRows.length) out.push(`Merged with ${app.mergedRows.length === 1 ? "row" : "rows"} ${app.mergedRows.join(", ")}`);
  return out.join(" · ");
}

export function alsoAppliedText(app: ClassifiedApplication): string {
  return app.otherApplications
    .map((o) => `${o.job || "another job"} (${o.manager || "no hiring manager"}): ${o.status || "no status"}`)
    .join("; ");
}

/** Days waiting as a number when there is one; "No date" or blank otherwise. */
function daysCell(app: ClassifiedApplication): XlsxCell {
  const v = app.verdict;
  if (v.kind === "stuck" || v.kind === "waiting") return v.days;
  if (v.kind === "needsDate") return "No date";
  return null;
}

function limitCell(app: ClassifiedApplication): XlsxCell {
  const v = app.verdict;
  return v.kind === "stuck" || v.kind === "waiting" ? v.thresholdDays : null;
}

const SHEET_COLUMNS: { label: string; width: number; value: (a: ClassifiedApplication) => XlsxCell }[] = [
  { label: "Row", width: 7, value: (a) => a.row },
  { label: "Candidate", width: 24, value: (a) => a.name },
  { label: "Candidate email", width: 28, value: (a) => a.email },
  { label: "Job title", width: 24, value: (a) => a.job },
  { label: "Hiring manager", width: 18, value: (a) => a.manager || "Unassigned" },
  { label: "Type", width: 15, value: (a) => TYPE_LABELS[a.verdict.kind] },
  { label: "Status", width: 22, value: (a) => a.status },
  { label: "Status date", width: 14, value: (a) => (a.statusDate !== null ? dayToISO(a.statusDate) : a.rawStatusDate.trim()) },
  { label: "Days waiting", width: 13, value: daysCell },
  { label: "Limit (days)", width: 12, value: limitCell },
  { label: "Next action", width: 48, value: nextActionText },
  { label: "Why", width: 44, value: whyText },
  { label: "Assessment score", width: 17, value: (a) => (/^-?\d+(\.\d+)?$/.test(scoreText(a)) ? Number(scoreText(a)) : scoreText(a)) },
  { label: "Also applied", width: 40, value: alsoAppliedText },
  { label: "Notes", width: 32, value: notesText },
];

/** The candidate table as one spreadsheet sheet, rows in the order given. */
export function candidateSheet(rows: ClassifiedApplication[], sheetName: string): XlsxSheet {
  return {
    name: sheetName,
    columns: SHEET_COLUMNS.map(({ label, width }) => ({ label, width })),
    rows: rows.map((a) => SHEET_COLUMNS.map((c) => c.value(a))),
  };
}

/** "Stuck candidates - Dana Wu - 2026-11-30.xlsx". Plain ASCII so every mail program keeps it intact. */
export function xlsxFileName(managerName: string, asOf: DayNumber, label = "Stuck candidates"): string {
  return exportFileName(managerName, asOf, label, "xlsx");
}

/** "Stuck candidates - Dana Wu - 2026-11-30.html". */
export function htmlFileName(managerName: string, asOf: DayNumber, label = "Stuck candidates"): string {
  return exportFileName(managerName, asOf, label, "html");
}

function exportFileName(managerName: string, asOf: DayNumber, label: string, ext: string): string {
  const name = managerName
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${label}${name ? ` - ${name}` : ""} - ${dayToISO(asOf)}.${ext}`;
}

/** Lower case, accents removed: "Zoë" and "zoe" match. */
function fold(value: string): string {
  return value.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Everything the table shows for a candidate, as one string to search in. */
function searchableText(a: ClassifiedApplication): string {
  return fold(
    [
      a.name,
      a.email,
      a.job,
      a.manager || "Unassigned",
      TYPE_LABELS[a.verdict.kind],
      a.status,
      statusDateText(a),
      nextActionText(a),
      whyText(a),
      scoreText(a),
      alsoAppliedText(a),
      notesText(a),
      String(a.row),
    ].join("\n"),
  );
}

/**
 * The search box: a candidate matches when every word typed appears somewhere in their row
 * (name, email, job, manager, type, status, next action, and so on). Case and accents don't matter.
 */
export function matchesSearch(a: ClassifiedApplication, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = searchableText(a);
  return words.every((w) => text.includes(w));
}
