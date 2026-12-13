import { formatDay } from "./dates";
import { listWithMore, plural } from "./issues";
import { normalizeKey } from "./rules";
import type { CleanRow } from "./normalize";
import type { Application, Issue } from "./types";

export interface DedupeResult {
  applications: Application[];
  duplicateRowsMerged: number;
  issues: Issue[];
}

/** Who the person is: email when we have it, otherwise their name. */
export function personKey(r: { email: string; name: string }): string {
  return r.email ? `email:${r.email}` : `name:${normalizeKey(r.name)}`;
}

function applicationKey(r: CleanRow): string {
  return `${personKey(r)}|job:${normalizeKey(r.job)}`;
}

function sameDetails(a: CleanRow, b: CleanRow): boolean {
  return (
    normalizeKey(a.name) === normalizeKey(b.name) &&
    a.email === b.email &&
    normalizeKey(a.job) === normalizeKey(b.job) &&
    a.managerKey === b.managerKey &&
    normalizeKey(a.status) === normalizeKey(b.status) &&
    a.statusDate === b.statusDate &&
    a.rawStatusDate === b.rawStatusDate &&
    a.score === b.score
  );
}

function describeVersion(r: CleanRow): string {
  const status = r.status || "(no status)";
  const date = r.statusDate !== null ? formatDay(r.statusDate) : r.rawStatusDate ? `"${r.rawStatusDate}"` : "no date";
  return `${status}, ${date} (row ${r.row})`;
}

/**
 * Merge rows that describe the same application (same person, same job):
 * - identical rows: keep one;
 * - rows that disagree: keep the one with the latest Status Date and report the conflict.
 * Then note, on each application, the same person's other jobs.
 */
export function dedupe(rows: CleanRow[]): DedupeResult {
  const issues: Issue[] = [];
  const groups = new Map<string, CleanRow[]>();
  for (const r of rows) {
    const k = applicationKey(r);
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }

  const exactDupes: { name: string; rows: number[] }[] = [];
  const conflicts: { name: string; job: string; versions: CleanRow[]; winner: CleanRow }[] = [];
  const applications: Application[] = [];
  let merged = 0;

  for (const [id, group] of groups) {
    let winner = group[0];
    if (group.length > 1) {
      merged += group.length - 1;
      const allSame = group.every((r) => sameDetails(r, group[0]));
      if (allSame) {
        exactDupes.push({ name: group[0].name || group[0].email, rows: group.map((r) => r.row) });
      } else {
        // Latest Status Date wins; rows without a usable date lose; ties go to the later row.
        winner = group.reduce((best, r) => {
          const bd = best.statusDate ?? -Infinity;
          const rd = r.statusDate ?? -Infinity;
          return rd >= bd ? r : best;
        });
        conflicts.push({ name: winner.name || winner.email, job: winner.job, versions: group, winner });
      }
    }
    applications.push({
      id,
      row: winner.row,
      name: winner.name || winner.email,
      email: winner.email,
      job: winner.job,
      manager: winner.manager,
      managerKey: winner.managerKey,
      status: winner.status,
      rawStatusDate: winner.rawStatusDate,
      statusDate: winner.statusDate,
      score: winner.score,
      mergedRows: group.filter((r) => r !== winner).map((r) => r.row),
      otherApplications: [],
    });
  }

  if (exactDupes.length) {
    const rowsAll = exactDupes.flatMap((d) => d.rows.slice(1));
    issues.push({
      level: "info",
      code: "duplicate-row",
      message: `${plural(rowsAll.length, "row")} ${rowsAll.length === 1 ? "is an exact copy" : "are exact copies"} of another row: ${listWithMore(
        exactDupes.map((d) => `${d.name} (rows ${d.rows.join(", ")})`),
      )}.`,
      action: "Kept one copy of each.",
      rows: rowsAll,
    });
  }

  if (conflicts.length) {
    const detailed = conflicts.length <= 10;
    if (detailed) {
      for (const c of conflicts) {
        const others = c.versions.filter((v) => v !== c.winner);
        issues.push({
          level: "warning",
          code: "conflicting-rows",
          message: `${c.name}${c.job ? ` (${c.job})` : ""} appears in ${c.versions.length} rows that disagree: ${[c.winner, ...others]
            .map(describeVersion)
            .join("; ")}.`,
          action: `Used the most recent one: ${describeVersion(c.winner)}. Check Discovered if that looks wrong.`,
          rows: c.versions.map((v) => v.row),
        });
      }
    } else {
      issues.push({
        level: "warning",
        code: "conflicting-rows",
        message: `${conflicts.length} candidates appear in several rows for the same job with different details, for example ${listWithMore(
          conflicts.map((c) => c.name),
          3,
        )}.`,
        action: "For each one, used the row with the most recent Status Date.",
        rows: conflicts.flatMap((c) => c.versions.map((v) => v.row)),
      });
    }
  }

  // The same person applying for more than one job: keep every application, and link them.
  const byPerson = new Map<string, Application[]>();
  for (const a of applications) {
    const k = personKey(a);
    const list = byPerson.get(k);
    if (list) list.push(a);
    else byPerson.set(k, [a]);
  }
  const multi: { name: string; count: number; rows: number[] }[] = [];
  for (const list of byPerson.values()) {
    if (list.length < 2) continue;
    for (const a of list) {
      a.otherApplications = list
        .filter((o) => o !== a)
        .map((o) => ({ job: o.job, manager: o.manager, status: o.status }));
    }
    multi.push({ name: list[0].name, count: list.length, rows: list.map((a) => a.row) });
  }
  if (multi.length) {
    issues.push({
      level: "info",
      code: "multiple-jobs",
      message: `${plural(multi.length, "person", "people")} applied for more than one job: ${listWithMore(
        multi.map((m) => `${m.name} (${m.count} jobs)`),
      )}.`,
      action: "Kept every application. Each list mentions the person's other applications, so managers don't call twice.",
      rows: multi.flatMap((m) => m.rows),
    });
  }

  return { applications, duplicateRowsMerged: merged, issues };
}
