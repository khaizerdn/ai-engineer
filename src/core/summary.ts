import { plural } from "./issues";
import type { AnalysisResult } from "./types";

/**
 * The one line above the table that says what happened to every row of the file, so nothing
 * is left out without the office manager being told:
 *   "9 rows: 6 candidates · 2 blank rows skipped · 1 row with no name or email left out (row 4)"
 */

export interface FileSummary {
  /** The parts of the line, in order. The first is always "N rows: M candidates". */
  parts: string[];
  /** True when every row ended up somewhere: a candidate, merged, skipped or left out. */
  balanced: boolean;
}

/** "row 4", "rows 4 and 9", "rows 4, 9, 12 and 3 more". */
function rowsText(rows: number[] | undefined, show = 3): string {
  if (!rows || rows.length === 0) return "";
  if (rows.length === 1) return `row ${rows[0]}`;
  if (rows.length <= show + 1) return `rows ${rows.slice(0, -1).join(", ")} and ${rows[rows.length - 1]}`;
  return `rows ${rows.slice(0, show).join(", ")} and ${rows.length - show} more`;
}

export function fileSummary(result: AnalysisResult): FileSummary {
  const r = result.reconciliation;
  const parts = [`${plural(r.rowsRead, "row")}: ${plural(r.applications, "candidate")}`];

  if (r.duplicateRowsMerged > 0) parts.push(`${plural(r.duplicateRowsMerged, "duplicate row")} merged`);
  if (r.blankRowsSkipped > 0) parts.push(`${plural(r.blankRowsSkipped, "blank row")} skipped`);
  if (r.unusableRows > 0) {
    const where = rowsText(result.issues.find((i) => i.code === "unusable-row")?.rows);
    parts.push(`${plural(r.unusableRows, "row")} with no name or email left out${where ? ` (${where})` : ""}`);
  }
  const ignored = result.columns.unknown;
  if (ignored.length > 0) {
    parts.push(`${ignored.length === 1 ? "column" : "columns"} not used: ${ignored.map((c) => `"${c}"`).join(", ")}`);
  }

  return { parts, balanced: r.balanced };
}
