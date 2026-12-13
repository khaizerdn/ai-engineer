import { findStatusRule, normalizeKey, type Rules, type StatusRule } from "./rules";
import type { Application, ClassifiedApplication, DayNumber, Issue, ManagerReport, Verdict } from "./types";
import { listWithMore, plural } from "./issues";

export interface ClassifyResult {
  classified: ClassifiedApplication[];
  issues: Issue[];
}

export const NEEDS_DATE_REASON: Record<"missing" | "unreadable" | "future", string> = {
  missing: "No status date, so we can't tell how long they've waited",
  unreadable: "The status date can't be read, so we can't tell how long they've waited",
  future: "The status date is after the date days are counted up to",
};

export function classify(
  applications: Application[],
  rules: Rules,
  asOf: DayNumber,
  dateProblems: Map<number, "missing" | "unreadable" | "future" | null>,
): ClassifyResult {
  const issues: Issue[] = [];
  const ruleCache = new Map<string, StatusRule | undefined>();
  const unknownStatuses = new Map<string, number[]>();
  const blankStatus: number[] = [];
  const missingDate: number[] = [];

  const classified = applications.map((a): ClassifiedApplication => {
    const statusKey = normalizeKey(a.status);
    let rule = ruleCache.get(statusKey);
    if (!ruleCache.has(statusKey)) {
      rule = findStatusRule(rules, a.status);
      ruleCache.set(statusKey, rule);
    }

    const unknownStatus = !rule;
    if (!a.status) blankStatus.push(a.row);
    else if (!rule) {
      const list = unknownStatuses.get(a.status) ?? [];
      list.push(a.row);
      unknownStatuses.set(a.status, list);
    }

    const status = rule ? rule.name : a.status || "(no status)";
    let verdict: Verdict;

    if (rule?.closed) {
      verdict = { kind: "closed" };
    } else {
      const threshold = rule ? rule.stuckAfterDays! : rules.unknownStatus.stuckAfterDays;
      const reason = rule ? rule.reason : rules.unknownStatus.reason;
      const nextAction = rule ? rule.nextAction : rules.unknownStatus.nextAction;
      if (a.statusDate === null) {
        const problem = dateProblems.get(a.row) ?? "missing";
        if (problem === "missing") missingDate.push(a.row);
        verdict = {
          kind: "needsDate",
          reason: NEEDS_DATE_REASON[problem],
          nextAction: `Check ${a.name}'s status date in Discovered`,
        };
      } else {
        const days = asOf - a.statusDate;
        verdict =
          days > threshold
            ? { kind: "stuck", days, thresholdDays: threshold, reason, nextAction }
            : { kind: "waiting", days, thresholdDays: threshold };
      }
    }

    return { ...a, status, verdict, unknownStatus };
  });

  if (unknownStatuses.size) {
    const names = [...unknownStatuses.keys()];
    issues.push({
      level: "warning",
      code: "unknown-status",
      message: `${plural(names.length, "status", "statuses")} the rules don't know: ${listWithMore(names.map((n) => `"${n}"`))}.`,
      action: `Used the general rule (stuck after ${rules.unknownStatus.stuckAfterDays} days). If this is a new status in Discovered, add it to the rules.`,
      rows: [...unknownStatuses.values()].flat(),
    });
  }
  if (blankStatus.length) {
    issues.push({
      level: "warning",
      code: "missing-status",
      message: `${plural(blankStatus.length, "candidate")} ${blankStatus.length === 1 ? "has" : "have"} no status.`,
      action: `Used the general rule (stuck after ${rules.unknownStatus.stuckAfterDays} days).`,
      rows: blankStatus,
    });
  }
  if (missingDate.length) {
    issues.push({
      level: "warning",
      code: "missing-date",
      message: `${plural(missingDate.length, "open candidate")} ${missingDate.length === 1 ? "has" : "have"} no Status Date.`,
      action: 'Listed them under "No status date" in their manager\'s list so they are not missed.',
      rows: missingDate,
    });
  }

  return { classified, issues };
}

/** One report per hiring manager (sorted by name), with Unassigned last. */
export function groupByManager(classified: ClassifiedApplication[]): { managers: ManagerReport[]; issues: Issue[] } {
  const reports = new Map<string, ManagerReport>();
  for (const a of classified) {
    let r = reports.get(a.managerKey);
    if (!r) {
      r = {
        key: a.managerKey,
        name: a.managerKey ? a.manager : "Unassigned",
        isUnassigned: !a.managerKey,
        stuck: [],
        needsDate: [],
        waiting: [],
        closed: [],
        waitingCount: 0,
        closedCount: 0,
      };
      reports.set(a.managerKey, r);
    }
    switch (a.verdict.kind) {
      case "stuck":
        r.stuck.push(a);
        break;
      case "needsDate":
        r.needsDate.push(a);
        break;
      case "waiting":
        r.waiting.push(a);
        r.waitingCount++;
        break;
      case "closed":
        r.closed.push(a);
        r.closedCount++;
        break;
    }
  }

  const daysOf = (a: ClassifiedApplication) =>
    a.verdict.kind === "stuck" || a.verdict.kind === "waiting" ? a.verdict.days : 0;
  const byDays = (x: ClassifiedApplication, y: ClassifiedApplication) => daysOf(y) - daysOf(x) || x.name.localeCompare(y.name);
  for (const r of reports.values()) {
    r.stuck.sort(byDays);
    r.waiting.sort(byDays);
    r.needsDate.sort((x, y) => x.name.localeCompare(y.name));
    r.closed.sort((x, y) => x.name.localeCompare(y.name));
  }

  const managers = [...reports.values()].sort((a, b) => {
    if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

  const issues: Issue[] = [];
  const unassigned = reports.get("");
  if (unassigned) {
    const all = classified.filter((a) => !a.managerKey);
    const open = unassigned.stuck.length + unassigned.needsDate.length;
    issues.push({
      level: "warning",
      code: "missing-manager",
      message: `${plural(all.length, "candidate")} ${all.length === 1 ? "has" : "have"} no hiring manager${
        open ? `, and ${open} of them ${open === 1 ? "needs" : "need"} action` : ""
      }.`,
      action: 'Put them in the "Unassigned" list for the office manager to handle or forward.',
      rows: all.map((a) => a.row),
    });
  }

  return { managers, issues };
}
