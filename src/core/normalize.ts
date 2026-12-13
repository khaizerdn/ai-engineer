import { decideDateOrder, formatDay, parseDate, type DateOrder } from "./dates";
import { normalizeKey } from "./rules";
import type { ColumnMapping, DayNumber, FieldKey, Issue } from "./types";
import { describeRows } from "./issues";

/** A cleaned-up data row, before duplicates are merged. */
export interface CleanRow {
  row: number;
  name: string;
  email: string;
  job: string;
  manager: string;
  managerKey: string;
  status: string;
  rawStatusDate: string;
  statusDate: DayNumber | null;
  dateProblem: "missing" | "unreadable" | "future" | null;
  score: string;
}

export interface NormalizeResult {
  rows: CleanRow[];
  blankRowsSkipped: number;
  unusableRows: number;
  issues: Issue[];
  dateOrder: { used: DateOrder; source: "file" | "settings" };
  latestStatusDate: DayNumber | null;
}

/** Remove control characters and line breaks, and collapse runs of spaces. */
export function cleanCell(value: string | undefined): string {
  if (!value) return "";
  return value
    .replace(/[\u0000-\u001f\u007f-\u009f​-‍﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeRows(
  dataRows: { row: number; cells: string[] }[],
  mapping: ColumnMapping,
  opts: { asOf: DayNumber; fallbackDateOrder: DateOrder },
): NormalizeResult {
  const issues: Issue[] = [];
  const headerCount = mapping.headers.length;
  const get = (cells: string[], f: FieldKey) => {
    const col = mapping.fields[f];
    return col === undefined ? "" : cleanCell(cells[col]);
  };

  const blankRows: number[] = [];
  const shortRows: number[] = [];
  const longRows: number[] = [];
  const unusable: number[] = [];
  const kept: { row: number; cells: string[] }[] = [];

  for (const r of dataRows) {
    if (r.cells.every((c) => cleanCell(c) === "")) {
      blankRows.push(r.row);
      continue;
    }
    if (r.cells.length < headerCount) shortRows.push(r.row);
    if (r.cells.length > headerCount && r.cells.slice(headerCount).some((c) => cleanCell(c) !== "")) {
      longRows.push(r.row);
    }
    if (!get(r.cells, "name") && !get(r.cells, "email")) {
      unusable.push(r.row);
      continue;
    }
    kept.push(r);
  }

  if (blankRows.length) {
    issues.push({
      level: "info",
      code: "blank-rows",
      message: `${blankRows.length} blank ${blankRows.length === 1 ? "row" : "rows"} in the file.`,
      action: "Skipped them.",
      rows: blankRows,
    });
  }
  if (shortRows.length) {
    issues.push({
      level: "info",
      code: "ragged-row",
      message: `${describeRows(shortRows.length)} fewer cells than there are columns.`,
      action: "Treated the missing cells as blank.",
      rows: shortRows,
    });
  }
  if (longRows.length) {
    issues.push({
      level: "warning",
      code: "ragged-row",
      message: `${describeRows(longRows.length)} more cells than there are columns, probably a stray comma in a name.`,
      action: "Read the cells that line up with the headers and ignored the extra ones. Check these rows.",
      rows: longRows,
    });
  }
  if (unusable.length) {
    issues.push({
      level: "warning",
      code: "unusable-row",
      message: `${describeRows(unusable.length)} no candidate name and no email.`,
      action: "Set them aside: there is no way to tell who they are. Check these rows in Discovered.",
      rows: unusable,
    });
  }

  // Decide how to read dates like 03/04/2026 using the whole file, then read every date.
  const rawDates = kept.map((r) => get(r.cells, "statusDate"));
  const decision = decideDateOrder(rawDates, opts.fallbackDateOrder);
  if (decision.mixed) {
    issues.push({
      level: "warning",
      code: "mixed-date-order",
      message: "Some dates are written month-first (like 11/18/2026) and others day-first (like 18/11/2026).",
      action: `Read each date the only way it makes sense. For dates that could go either way, assumed ${decision.order === "MDY" ? "month-first" : "day-first"}.`,
    });
  } else if (decision.source === "settings" && decision.ambiguousCount > 0) {
    issues.push({
      level: "warning",
      code: "ambiguous-date-order",
      message: `${decision.ambiguousCount} ${decision.ambiguousCount === 1 ? "date" : "dates"} like 03/04/2026 could be read as month-first or day-first, and the file gives no clue which.`,
      action: `Assumed ${decision.order === "MDY" ? "month-first (03/04 = 4 March)" : "day-first (03/04 = 3 April)"}. You can change this in Settings.`,
    });
  }

  const managerSpellings = new Map<string, Map<string, number>>();
  const unreadable: number[] = [];
  const future: number[] = [];
  let latest: DayNumber | null = null;

  const rows: CleanRow[] = kept.map((r, i) => {
    const rawStatusDate = rawDates[i];
    let statusDate: DayNumber | null = null;
    let dateProblem: CleanRow["dateProblem"] = null;
    if (!rawStatusDate) {
      dateProblem = "missing";
    } else {
      const parsed = parseDate(rawStatusDate, decision.order);
      if (parsed === null) {
        dateProblem = "unreadable";
        unreadable.push(r.row);
      } else {
        if (latest === null || parsed > latest) latest = parsed;
        if (parsed > opts.asOf) {
          dateProblem = "future";
          future.push(r.row);
        } else {
          statusDate = parsed;
        }
      }
    }

    const manager = get(r.cells, "manager");
    const managerKey = normalizeKey(manager);
    if (managerKey) {
      const spellings = managerSpellings.get(managerKey) ?? new Map<string, number>();
      spellings.set(manager, (spellings.get(manager) ?? 0) + 1);
      managerSpellings.set(managerKey, spellings);
    }

    return {
      row: r.row,
      name: get(r.cells, "name"),
      email: get(r.cells, "email").toLowerCase(),
      job: get(r.cells, "job"),
      manager,
      managerKey,
      status: get(r.cells, "status"),
      rawStatusDate,
      statusDate,
      dateProblem,
      score: get(r.cells, "score"),
    };
  });

  if (unreadable.length) {
    issues.push({
      level: "warning",
      code: "unreadable-date",
      message: `${describeRows(unreadable.length)} a Status Date the tool can't read.`,
      action: 'Listed these candidates under "No status date" so they are not missed.',
      rows: unreadable,
    });
  }
  if (future.length) {
    issues.push({
      level: "warning",
      code: "future-date",
      message: `${describeRows(future.length)} a Status Date after ${formatDay(opts.asOf)}, the date days are counted up to.`,
      action: 'Listed these candidates under "No status date". If the date to count up to is wrong, change it at the top of the page.',
      rows: future,
    });
  }

  // Use the most common spelling of each manager's name, and say so if there were several.
  const variants: string[] = [];
  const display = new Map<string, string>();
  for (const [key, spellings] of managerSpellings) {
    const sorted = [...spellings.entries()].sort((a, b) => b[1] - a[1]);
    display.set(key, sorted[0][0]);
    if (sorted.length > 1) variants.push(sorted.map(([s]) => `"${s}"`).join(", "));
  }
  for (const r of rows) if (r.managerKey) r.manager = display.get(r.managerKey)!;
  if (variants.length) {
    issues.push({
      level: "info",
      code: "manager-name-variants",
      message: `Some hiring manager names are written in more than one way: ${variants.join("; ")}.`,
      action: "Treated each set as one person.",
    });
  }

  return {
    rows,
    blankRowsSkipped: blankRows.length,
    unusableRows: unusable.length,
    issues,
    dateOrder: { used: decision.order, source: decision.source },
    latestStatusDate: latest,
  };
}
