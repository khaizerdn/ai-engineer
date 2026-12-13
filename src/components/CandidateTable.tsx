"use client";

import { useState } from "react";
import type { ClassifiedApplication } from "@/core/types";
import { alsoAppliedText, nextActionText, notesText, scoreText, statusDateText, whyText } from "@/core/table";
import { Avatar } from "@/components/Avatar";
import { CandidateDetails } from "@/components/CandidateDetails";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { daysBadge, statusDot, TYPE_LABELS, TYPE_TAG } from "@/lib/look";
import { num } from "@/lib/text";

const PAGE_SIZE = 100;

const TEST_IDS = {
  stuck: "stuck-row",
  needsDate: "needs-date-row",
  waiting: "waiting-row",
  closed: "closed-row",
} as const;

/** Spreadsheet-style columns: one line per candidate, one fact per column. */
const COLUMNS = [
  { key: "row", label: "Row", width: 64 },
  { key: "candidate", label: "Candidate", width: 190 },
  { key: "email", label: "Email", width: 230 },
  { key: "job", label: "Job title", width: 150 },
  { key: "manager", label: "Hiring manager", width: 140 },
  { key: "type", label: "Type", width: 138 },
  { key: "status", label: "Status", width: 204 },
  { key: "date", label: "Status date", width: 152 },
  { key: "days", label: "Days waiting", width: 108 },
  { key: "next", label: "Next action", width: 320 },
  { key: "why", label: "Why", width: 290 },
  { key: "score", label: "Assessment score", width: 140 },
  { key: "also", label: "Also applied", width: 240 },
  { key: "notes", label: "Notes", width: 220 },
] as const;

const TOTAL_WIDTH = COLUMNS.reduce((n, c) => n + c.width, 0);

/** One cell: a single line, cut off with "…" when too long, full text on hover. */
function Cell({
  children,
  title,
  className,
  sticky,
}: {
  children: React.ReactNode;
  title?: string;
  className?: string;
  sticky?: "row" | "candidate";
}) {
  return (
    <td
      title={title}
      className={cn(
        "h-10 overflow-hidden border-r border-b border-zinc-100 px-3 text-sm whitespace-nowrap text-ellipsis",
        sticky === "row" && "sticky left-0 z-10 bg-white group-hover:bg-zinc-50 group-focus-visible:bg-zinc-50",
        sticky === "candidate" && "sticky left-16 z-10 border-r-zinc-200 bg-white group-hover:bg-zinc-50 group-focus-visible:bg-zinc-50",
        className,
      )}
    >
      {children}
    </td>
  );
}

interface CandidateTableProps {
  rows: ClassifiedApplication[];
  emptyText: string;
}

export function CandidateTable({ rows, emptyText }: CandidateTableProps) {
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<ClassifiedApplication | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const visible = showAll ? rows : rows.slice(0, PAGE_SIZE);

  const openDetails = (app: ClassifiedApplication) => {
    setSelected(app);
    setDetailsOpen(true);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-auto print:overflow-visible" data-testid="candidate-table">
        <table className="table-fixed border-separate border-spacing-0" style={{ width: TOTAL_WIDTH, minWidth: "100%" }}>
          <colgroup>
            {COLUMNS.map((c) => (
              <col key={c.key} style={{ width: c.width }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    "sticky top-0 z-20 h-9 border-r border-b border-zinc-200 bg-zinc-50 px-3 text-left text-xs font-medium whitespace-nowrap text-zinc-500",
                    c.key === "row" && "left-0 z-30 text-right",
                    c.key === "candidate" && "left-16 z-30",
                  )}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((app) => {
              const badge = daysBadge(app);
              const also = alsoAppliedText(app);
              const note = notesText(app);
              const nextAction = nextActionText(app);
              const reason = whyText(app);
              const date = statusDateText(app);
              const score = scoreText(app);
              return (
                <tr
                  key={app.id}
                  data-testid={TEST_IDS[app.verdict.kind]}
                  tabIndex={0}
                  aria-label={`Show details for ${app.name}`}
                  onClick={() => openDetails(app)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openDetails(app);
                    }
                  }}
                  className="group cursor-pointer outline-none hover:bg-zinc-50 focus-visible:bg-zinc-50 focus-visible:[&>td]:shadow-[inset_0_2px_0_0_var(--color-sky-500),inset_0_-2px_0_0_var(--color-sky-500)]"
                >
                  <Cell sticky="row" className="text-right text-xs text-zinc-400 tabular-nums">
                    {app.row}
                  </Cell>
                  <Cell sticky="candidate" title={app.name}>
                    <span className="flex items-center gap-2">
                      <Avatar name={app.name} />
                      <span className="truncate font-medium text-zinc-900">{app.name}</span>
                    </span>
                  </Cell>
                  <Cell title={app.email} className="text-zinc-700">
                    {app.email || <span className="text-zinc-300">—</span>}
                  </Cell>
                  <Cell title={app.job} className="text-zinc-700">
                    {app.job || <span className="text-zinc-400">—</span>}
                  </Cell>
                  <Cell title={app.manager || "No hiring manager"}>
                    {app.manager ? (
                      <span className="flex items-center gap-2">
                        <Avatar name={app.manager} size="sm" />
                        <span className="truncate">{app.manager}</span>
                      </span>
                    ) : (
                      <span className="text-zinc-400 italic">Unassigned</span>
                    )}
                  </Cell>
                  <Cell>
                    <span
                      className={cn(
                        "inline-flex rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                        TYPE_TAG[app.verdict.kind],
                      )}
                    >
                      {TYPE_LABELS[app.verdict.kind]}
                    </span>
                  </Cell>
                  <Cell title={app.status}>
                    <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-xs">
                      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", statusDot(app.status))} />
                      <span className="truncate">{app.status}</span>
                    </span>
                  </Cell>
                  <Cell
                    title={app.statusDate === null && date ? `Couldn't read this date: "${date}"` : date}
                    className={cn("tabular-nums", app.statusDate === null ? "text-amber-700 italic" : "text-zinc-700")}
                  >
                    {date || <span className="text-zinc-300 not-italic">—</span>}
                  </Cell>
                  <Cell title={badge.title}>
                    <span className={cn("inline-flex rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums", badge.className)}>
                      {badge.text}
                    </span>
                  </Cell>
                  <Cell title={nextAction} className="text-zinc-900">
                    {nextAction || <span className="text-zinc-400">—</span>}
                  </Cell>
                  <Cell title={reason} className="text-zinc-600">
                    {reason}
                  </Cell>
                  <Cell title={score} className="text-right text-zinc-700 tabular-nums">
                    {score || <span className="text-zinc-300">—</span>}
                  </Cell>
                  <Cell title={also} className="text-zinc-600">
                    {also || <span className="text-zinc-300">—</span>}
                  </Cell>
                  <Cell title={note} className="text-zinc-600">
                    {note || <span className="text-zinc-300">—</span>}
                  </Cell>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length} className="h-24 border-b border-zinc-100 px-4 text-sm text-zinc-500">
                  <span className="sticky left-4">{emptyText}</span>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > PAGE_SIZE && !showAll && (
        <div className="flex items-center justify-center border-t border-zinc-100 p-3 print:hidden">
          <Button variant="outline" onClick={() => setShowAll(true)}>
            Show all {num(rows.length)}
          </Button>
        </div>
      )}
      <CandidateDetails app={selected} open={detailsOpen} onOpenChange={setDetailsOpen} />
    </div>
  );
}
