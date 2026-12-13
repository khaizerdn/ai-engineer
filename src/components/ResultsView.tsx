"use client";

import { useMemo, useState } from "react";
import { Inbox, Settings as SettingsIcon, Upload, UserX, Users } from "lucide-react";
import type { AnalysisResult, ClassifiedApplication, ManagerReport } from "@/core/types";
import { formatDay } from "@/core/dates";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CandidateTable } from "@/components/CandidateTable";
import { EmailActions } from "@/components/EmailActions";
import { GmailAllDrafts } from "@/components/GmailAllDrafts";
import { gmailEnabled } from "@/lib/gmail";
import { avatarColour, initials, TYPE_LABELS } from "@/lib/look";
import { num } from "@/lib/text";
import { cn } from "@/lib/utils";

interface ResultsViewProps {
  result: AnalysisResult;
  onOpenSettings?: () => void;
  onLoadAnother?: () => void;
  /**
   * "export": the read-only copy inside a downloaded page. Same screen, same table, same details,
   * without the buttons that need the app (download, Gmail, settings, upload).
   */
  mode?: "app" | "export";
  /** Where the screen starts: a manager (see managerValue) and a type filter. */
  initialManager?: string;
  initialType?: TypeFilter;
}

const ALL = "__all__";

export type TypeFilter = "all" | "stuck" | "needsDate" | "waiting" | "closed";

const TYPE_FILTERS: { key: TypeFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "stuck", label: TYPE_LABELS.stuck },
  { key: "needsDate", label: TYPE_LABELS.needsDate },
  { key: "waiting", label: TYPE_LABELS.waiting },
  { key: "closed", label: TYPE_LABELS.closed },
];

export function managerValue(m: ManagerReport) {
  return m.isUnassigned ? "unassigned" : m.key;
}

function rowsOf(m: ManagerReport, type: TypeFilter): ClassifiedApplication[] {
  switch (type) {
    case "all":
      return [...m.stuck, ...m.needsDate, ...m.waiting, ...m.closed];
    case "stuck":
      return m.stuck;
    case "needsDate":
      return m.needsDate;
    case "waiting":
      return m.waiting;
    case "closed":
      return m.closed;
  }
}

function daysOf(a: ClassifiedApplication) {
  return a.verdict.kind === "stuck" || a.verdict.kind === "waiting" ? a.verdict.days : -1;
}

/** The table's rows, in the order shown. The spreadsheets use the same rows and order. */
function tableRows(scope: ManagerReport[], type: TypeFilter): ClassifiedApplication[] {
  const list = scope.flatMap((m) => rowsOf(m, type));
  // With several managers or types in view, keep the longest waits at the top; stuck before no-date.
  if (scope.length > 1 || type === "all") {
    const rank = { stuck: 0, needsDate: 1, waiting: 2, closed: 3 } as const;
    return [...list].sort((a, b) => rank[a.verdict.kind] - rank[b.verdict.kind] || daysOf(b) - daysOf(a));
  }
  return list;
}

/** Start of a spreadsheet's file name for each type filter. */
const FILE_LABELS: Record<TypeFilter, string> = {
  all: "Candidates",
  stuck: "Stuck candidates",
  needsDate: "Candidates with no status date",
  waiting: "Candidates within limit",
  closed: "Closed candidates",
};

function ManagerAvatar({ m }: { m: ManagerReport }) {
  if (m.isUnassigned) {
    return (
      <span aria-hidden className="inline-grid size-5 place-items-center rounded-full bg-zinc-200 text-zinc-600">
        <UserX className="size-3" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn("inline-grid size-5 place-items-center rounded-full text-[9px] font-semibold text-white", avatarColour(m.name))}
    >
      {initials(m.name)}
    </span>
  );
}

export function ResultsView({
  result,
  onOpenSettings,
  onLoadAnother,
  mode = "app",
  initialManager = "",
  initialType = "all",
}: ResultsViewProps) {
  const exported = mode === "export";
  const managers = result.managers;
  const totalStuck = managers.reduce((n, m) => n + m.stuck.length, 0);
  const totalNoDate = managers.reduce((n, m) => n + m.needsDate.length, 0);
  const nothingToSend = managers.length === 0 || totalStuck + totalNoDate === 0;

  // Start on every candidate in the file; choosing a manager narrows the table and shows their email buttons.
  const [managerChoice, setManagerChoice] = useState<string>(initialManager);
  const [type, setType] = useState<TypeFilter>(initialType);
  const values = managers.map(managerValue);
  const selected = values.includes(managerChoice) ? managerChoice : ALL;
  const manager = managers.find((m) => managerValue(m) === selected) ?? null;
  const scope = useMemo(() => (manager ? [manager] : managers), [manager, managers]);

  const counts = useMemo(() => {
    const c = {} as Record<TypeFilter, number>;
    for (const t of TYPE_FILTERS) c[t.key] = scope.reduce((n, m) => n + rowsOf(m, t.key).length, 0);
    return c;
  }, [scope]);

  const rows = useMemo(() => tableRows(scope, type), [scope, type]);

  const actionCount = (m: ManagerReport) => m.stuck.length + m.needsDate.length;
  const emptyText =
    type === "all"
      ? `No candidates${manager ? ` for ${manager.name}` : ""}.`
      : `No candidates in "${TYPE_FILTERS.find((t) => t.key === type)!.label}"${manager ? ` for ${manager.name}` : ""}.`;

  const emailProps = {
    report: manager && actionCount(manager) > 0 ? manager : null,
    scopeName: manager?.name ?? "All managers",
    rows,
    scope,
    filter: type,
    selectedManager: selected === ALL ? "" : selected,
    result,
    asOf: result.asOf,
    fileLabel: FILE_LABELS[type],
  };

  const iconButtons = (
    <>
      <Button
        variant="outline"
        size="icon"
        className="size-9 rounded-lg"
        onClick={onOpenSettings}
        aria-label="Settings"
        title="Settings"
        data-testid="open-settings"
      >
        <SettingsIcon aria-hidden />
      </Button>
      <Button
        variant="outline"
        size="icon"
        className="size-9 rounded-lg"
        onClick={onLoadAnother}
        aria-label="Load another file"
        title="Load another file"
        data-testid="load-another"
      >
        <Upload aria-hidden />
      </Button>
    </>
  );

  return (
    <div data-testid="results" className="flex h-dvh flex-col bg-white print:h-auto">
      {exported ? (
        <h1 data-testid="export-title" className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-zinc-200 px-4 py-3 sm:px-6 print:hidden">
          <span className="text-base font-semibold text-zinc-900">
            Stuck candidates – {managers.length === 1 ? managers[0]!.name : "All managers"}
          </span>
          <span className="text-sm font-normal text-zinc-500">Counted up to {formatDay(result.asOf)}</span>
        </h1>
      ) : (
        <h1 className="sr-only">Stuck candidates</h1>
      )}
      <h2 className="hidden px-4 pt-4 text-xl font-semibold print:block">
        {manager ? (manager.isUnassigned ? "Candidates with no hiring manager" : `Stuck candidates for ${manager.name}`) : "All candidates"}
        , as of {formatDay(result.asOf)}
      </h2>

      {/*
        Phone: row 1 is the manager dropdown, then Download page and Send in Gmail; row 2 is the
        filters (one line, scrolls sideways) with Settings and upload on the right. Wide screens (1280px+): one row.
      */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-4 py-3 sm:gap-3 sm:px-6 print:hidden">
        {/* A downloaded page for one manager has nobody else to choose. */}
        {managers.length > (exported ? 1 : 0) && (
          <Select value={selected} onValueChange={setManagerChoice}>
            <SelectTrigger
              data-testid="manager-select"
              aria-label="Hiring manager"
              className="order-1 h-9 min-w-0 flex-1 rounded-lg sm:max-w-72 xl:max-w-none xl:min-w-56 xl:flex-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start" sideOffset={4}>
              <SelectItem value={ALL} data-testid="manager-option-all">
                <span aria-hidden className="inline-grid size-5 place-items-center rounded-full bg-zinc-900 text-white">
                  <Users className="size-3" />
                </span>
                All managers
              </SelectItem>
              {managers.map((m) => (
                <SelectItem key={managerValue(m)} value={managerValue(m)} data-testid={`manager-option-${managerValue(m)}`}>
                  <ManagerAvatar m={m} />
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {/* Download page, then Send in Gmail at the far right. */}
        {managers.length > 0 && !exported && (
          <div className="order-2 flex shrink-0 items-center gap-2 sm:ml-auto xl:order-5">
            <EmailActions part="download" {...emailProps} />
            <EmailActions part="send" {...emailProps} />
          </div>
        )}

        <div className="order-3 flex w-full min-w-0 items-center gap-2 xl:contents">
          {managers.length > 0 && (
            <div
              role="group"
              aria-label="Show"
              className="flex min-w-0 flex-1 flex-nowrap gap-1 overflow-x-auto rounded-xl bg-zinc-100 p-1 [scrollbar-width:none] xl:order-2 xl:flex-none [&::-webkit-scrollbar]:hidden"
            >
              {TYPE_FILTERS.map((t) => {
                const on = t.key === type;
                return (
                  <button
                    key={t.key}
                    type="button"
                    aria-pressed={on}
                    data-testid={`type-${t.key}`}
                    onClick={() => setType(t.key)}
                    className={cn(
                      "flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
                      on ? "bg-white font-medium text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900",
                    )}
                  >
                    {t.label}
                    <span className={cn("tabular-nums", on ? "text-zinc-500" : "text-zinc-400")}>{num(counts[t.key])}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Settings and upload sit right after the filters. */}
          {!exported && <div className="ml-auto flex shrink-0 items-center gap-2 xl:order-3 xl:ml-0">{iconButtons}</div>}
        </div>
      </div>

      {gmailEnabled && !nothingToSend && !exported && (
        <div className="border-b border-zinc-200 px-4 py-3 sm:px-6 print:hidden">
          <GmailAllDrafts
            managers={managers}
            rowsFor={(m) => tableRows([m], type)}
            asOf={result.asOf}
            fileLabel={FILE_LABELS[type]}
            filter={type}
            result={result}
          />
        </div>
      )}

      {nothingToSend && !exported && (
        <div
          data-testid="nothing-to-send"
          className="flex flex-col items-center gap-3 border-b border-zinc-200 px-6 py-12 text-center"
        >
          <Inbox className="size-10 text-sky-600" aria-hidden />
          <p className="text-xl font-semibold">Nothing to send this week</p>
          <p className="max-w-md text-zinc-500">
            {managers.length === 0
              ? "The file has no candidates the tool could use. Check the export in Discovered and try again."
              : result.reconciliation.waiting > 0
                ? "Every open candidate is still within their time limit. No emails are needed."
                : "Nobody in this file is waiting on the company. No emails are needed."}
          </p>
        </div>
      )}

      {managers.length > 0 && (
        <section className="flex min-h-0 flex-1 flex-col" aria-label="Candidates">
          <CandidateTable key={`${selected}-${type}`} rows={rows} emptyText={emptyText} />
        </section>
      )}
    </div>
  );
}
