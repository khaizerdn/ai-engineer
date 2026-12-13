/**
 * Shared types for the stuck-candidates engine.
 *
 * Everything in src/core is plain TypeScript with no React or Next.js imports,
 * so the same engine can later run on a server, in a scheduled job, or in a CLI.
 */

/** A calendar date as a whole number of days since 1970-01-01. No times, no time zones. */
export type DayNumber = number;

/** The columns the engine understands. */
export type FieldKey = "name" | "email" | "job" | "manager" | "status" | "statusDate" | "score";

export type IssueLevel = "error" | "warning" | "info";

export type IssueCode =
  | "empty-file"
  | "header-only"
  | "wrong-file-type"
  | "encoding"
  | "missing-column"
  | "unknown-column"
  | "duplicate-column"
  | "blank-rows"
  | "ragged-row"
  | "unusable-row"
  | "missing-manager"
  | "missing-date"
  | "unreadable-date"
  | "future-date"
  | "ambiguous-date-order"
  | "mixed-date-order"
  | "duplicate-row"
  | "conflicting-rows"
  | "multiple-jobs"
  | "unknown-status"
  | "missing-status"
  | "manager-name-variants"
  | "stale-export";

/** Something the user should know about the file. Always says what the tool did about it. */
export interface Issue {
  level: IssueLevel;
  code: IssueCode;
  /** Plain English: what is wrong. */
  message: string;
  /** Plain English: what the tool did about it. */
  action: string;
  /** Spreadsheet row numbers (the header is row 1), so the user can find them in Excel. */
  rows?: number[];
}

export interface ColumnMapping {
  /** The headers exactly as they appear in the file. */
  headers: string[];
  /** Which column index each known field was found in. */
  fields: Partial<Record<FieldKey, number>>;
  /** Headers the tool does not use. They are ignored, never an error. */
  unknown: string[];
}

export interface OtherApplication {
  job: string;
  manager: string;
  status: string;
}

/** One candidate applying for one job, after cleanup and duplicate merging. */
export interface Application {
  /** Stable id: email (or name) plus job. */
  id: string;
  /** Spreadsheet row this application came from (header = row 1). */
  row: number;
  name: string;
  email: string;
  job: string;
  /** Display name of the hiring manager, or "" when blank. */
  manager: string;
  /** Normalized manager name used for grouping, or "" when blank. */
  managerKey: string;
  /** Status as shown to the user (the rule's name when matched, otherwise the raw text). */
  status: string;
  /** Status Date text exactly as it appeared in the file. */
  rawStatusDate: string;
  statusDate: DayNumber | null;
  score: string;
  /** Other rows that were merged into this one (exact duplicates or conflicts). */
  mergedRows: number[];
  /** Same person's applications for other jobs in this file. */
  otherApplications: OtherApplication[];
}

export type Verdict =
  | { kind: "stuck"; days: number; thresholdDays: number; reason: string; nextAction: string }
  | { kind: "needsDate"; reason: string; nextAction: string }
  | { kind: "waiting"; days: number; thresholdDays: number }
  | { kind: "closed" };

export interface ClassifiedApplication extends Application {
  verdict: Verdict;
  /** True when the status did not match any rule, so the general rule was used. */
  unknownStatus: boolean;
}

export interface ManagerReport {
  /** Normalized manager name, or "" for the Unassigned group. */
  key: string;
  /** Display name, or "Unassigned". */
  name: string;
  isUnassigned: boolean;
  /** Stuck candidates, longest wait first. */
  stuck: ClassifiedApplication[];
  /** Open candidates with no usable Status Date. */
  needsDate: ClassifiedApplication[];
  /** Open candidates still inside their time limit, longest wait first. */
  waiting: ClassifiedApplication[];
  /** Rejected, hired or withdrawn. */
  closed: ClassifiedApplication[];
  waitingCount: number;
  closedCount: number;
}

/**
 * Proof that nothing was dropped:
 * rowsRead = blankRowsSkipped + unusableRows + duplicateRowsMerged + applications
 * applications = stuck + needsDate + waiting + closed
 */
export interface Reconciliation {
  rowsRead: number;
  blankRowsSkipped: number;
  unusableRows: number;
  duplicateRowsMerged: number;
  applications: number;
  stuck: number;
  needsDate: number;
  waiting: number;
  closed: number;
  balanced: boolean;
}

export interface AnalysisResult {
  ok: true;
  fileName: string;
  asOf: DayNumber;
  /** Named managers sorted by name, then Unassigned last (only if it has anyone). */
  managers: ManagerReport[];
  issues: Issue[];
  reconciliation: Reconciliation;
  columns: ColumnMapping;
  dateOrder: { used: "MDY" | "DMY"; source: "file" | "settings" };
  /** Latest Status Date found in the file, if any. */
  latestStatusDate: DayNumber | null;
}

/** The file could not be used at all (wrong type, required column missing). */
export interface AnalysisFailure {
  ok: false;
  fileName: string;
  title: string;
  message: string;
  issues: Issue[];
}

export type AnalysisOutcome = AnalysisResult | AnalysisFailure;

export interface EmailDraft {
  /** A short subject line. The recipient is typed in the mail program. */
  subject?: string;
  /** The email as plain text. */
  body: string;
  /** The same email formatted, with one table per type, for pasting into Gmail. */
  html?: string;
}
