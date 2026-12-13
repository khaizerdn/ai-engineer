import { classify, groupByManager } from "./classify";
import { formatDay } from "./dates";
import { dedupe } from "./dedupe";
import { normalizeRows } from "./normalize";
import { decodeBytes, mapColumns, parseCsv } from "./reader";
import type { Rules } from "./rules";
import type { AnalysisOutcome, AnalysisResult, DayNumber, Issue, Reconciliation } from "./types";

export interface AnalyzeOptions {
  /** Count days waiting up to this date (normally today). */
  asOf: DayNumber;
  rules: Rules;
}

/** How many days old the newest date can be before we warn that the export may be old. */
const STALE_AFTER_DAYS = 14;

const LEVEL_ORDER = { error: 0, warning: 1, info: 2 } as const;

function emptyResult(fileName: string, opts: AnalyzeOptions, issues: Issue[], headers: string[] = []): AnalysisResult {
  return {
    ok: true,
    fileName,
    asOf: opts.asOf,
    managers: [],
    issues,
    reconciliation: {
      rowsRead: 0,
      blankRowsSkipped: 0,
      unusableRows: 0,
      duplicateRowsMerged: 0,
      applications: 0,
      stuck: 0,
      needsDate: 0,
      waiting: 0,
      closed: 0,
      balanced: true,
    },
    columns: { headers, fields: {}, unknown: [] },
    dateOrder: { used: opts.rules.dateOrder, source: "settings" },
    latestStatusDate: null,
  };
}

/** Check a file's bytes (type and encoding), then analyze it. */
export function analyzeFile(bytes: Uint8Array, fileName: string, opts: AnalyzeOptions): AnalysisOutcome {
  const decoded = decodeBytes(bytes, fileName);
  if (!decoded.ok) return { ok: false, fileName, title: decoded.title, message: decoded.message, issues: decoded.issues };
  const outcome = analyzeText(decoded.text, fileName, opts);
  outcome.issues = [...decoded.issues, ...outcome.issues];
  return outcome;
}

/** The full pipeline: read -> map columns -> clean rows -> merge duplicates -> classify -> group by manager. */
export function analyzeText(text: string, fileName: string, opts: AnalyzeOptions): AnalysisOutcome {
  const table = parseCsv(text);

  // Skip blank lines above the header row.
  const headerIndex = table.findIndex((r) => r.some((c) => c.trim() !== ""));
  if (headerIndex === -1) {
    return emptyResult(fileName, opts, [
      {
        level: "info",
        code: "empty-file",
        message: "The file is empty.",
        action: "Nothing to check. If you expected applicants, export the list from Discovered again.",
      },
    ]);
  }

  const headers = table[headerIndex].map((h) => h.trim());
  const mapped = mapColumns(headers, opts.rules);
  if (!mapped.ok) return { ok: false, fileName, title: mapped.title, message: mapped.message, issues: mapped.issues };

  // Spreadsheet row numbers: the first line of the file is row 1.
  const dataRows = table.slice(headerIndex + 1).map((cells, i) => ({ row: headerIndex + 2 + i, cells }));
  if (dataRows.length === 0) {
    const r = emptyResult(fileName, opts, [
      ...mapped.issues,
      {
        level: "info",
        code: "header-only",
        message: "The file has column headings but no applicants.",
        action: "Nothing to check. If you expected applicants, export the list from Discovered again.",
      },
    ], headers);
    r.columns = mapped.mapping;
    return r;
  }

  const normalized = normalizeRows(dataRows, mapped.mapping, {
    asOf: opts.asOf,
    fallbackDateOrder: opts.rules.dateOrder,
  });
  const deduped = dedupe(normalized.rows);
  const dateProblems = new Map(normalized.rows.map((r) => [r.row, r.dateProblem]));
  const classified = classify(deduped.applications, opts.rules, opts.asOf, dateProblems);
  const grouped = groupByManager(classified.classified, opts.rules);

  const issues: Issue[] = [
    ...mapped.issues,
    ...normalized.issues,
    ...deduped.issues,
    ...classified.issues,
    ...grouped.issues,
  ];

  const latest = normalized.latestStatusDate;
  if (latest !== null && opts.asOf - latest > STALE_AFTER_DAYS) {
    issues.push({
      level: "warning",
      code: "stale-export",
      message: `The newest Status Date in this file is ${formatDay(latest)}, ${opts.asOf - latest} days before ${formatDay(opts.asOf)}.`,
      action: "Counted days up to the date at the top of the page. If this is an older export, change that date.",
    });
  }

  for (const issue of issues) issue.rows?.sort((a, b) => a - b);
  issues.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);

  const counts = { stuck: 0, needsDate: 0, waiting: 0, closed: 0 };
  for (const a of classified.classified) counts[a.verdict.kind]++;

  const reconciliation: Reconciliation = {
    rowsRead: dataRows.length,
    blankRowsSkipped: normalized.blankRowsSkipped,
    unusableRows: normalized.unusableRows,
    duplicateRowsMerged: deduped.duplicateRowsMerged,
    applications: classified.classified.length,
    ...counts,
    balanced: false,
  };
  reconciliation.balanced =
    reconciliation.rowsRead ===
      reconciliation.blankRowsSkipped +
        reconciliation.unusableRows +
        reconciliation.duplicateRowsMerged +
        reconciliation.applications &&
    reconciliation.applications === counts.stuck + counts.needsDate + counts.waiting + counts.closed;

  return {
    ok: true,
    fileName,
    asOf: opts.asOf,
    managers: grouped.managers,
    issues,
    reconciliation,
    columns: mapped.mapping,
    dateOrder: normalized.dateOrder,
    latestStatusDate: latest,
  };
}
