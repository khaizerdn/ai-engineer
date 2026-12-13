"use client";

import { useState } from "react";
import { CalendarX2, PartyPopper, UserX } from "lucide-react";
import type { ClassifiedApplication, DayNumber, ManagerReport } from "@/core/types";
import { formatDay } from "@/core/dates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmailActions } from "@/components/EmailActions";
import { cn } from "@/lib/utils";
import { plural } from "@/lib/text";

const PAGE_SIZE = 100;

interface ManagerListProps {
  report: ManagerReport;
  asOf: DayNumber;
  senderName: string;
  onOpenSettings: () => void;
}

export function ManagerList({ report, asOf, senderName, onOpenSettings }: ManagerListProps) {
  const hasWork = report.stuck.length > 0 || report.needsDate.length > 0;

  return (
    <div className="flex flex-col gap-6 pt-4">
      <h2 className="hidden text-xl font-semibold print:block">
        {report.isUnassigned ? "Candidates with no hiring manager" : `Stuck candidates for ${report.name}`}
        , as of {formatDay(asOf)}
      </h2>

      {report.isUnassigned && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-base text-amber-950">
          <UserX className="mt-0.5 size-5 shrink-0" aria-hidden />
          These candidates have no hiring manager in the export, so you will need to handle them
          yourself or forward them to the right person.
        </p>
      )}

      {hasWork ? (
        <EmailActions
          report={report}
          asOf={asOf}
          senderName={senderName}
          onOpenSettings={onOpenSettings}
        />
      ) : (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-6 text-lg">
          <PartyPopper className="size-6 shrink-0 text-primary" aria-hidden />
          Nobody is stuck for {report.name} this week.
        </div>
      )}

      {report.stuck.length > 0 && (
        <section aria-labelledby={`stuck-${report.key || "unassigned"}`} className="flex flex-col gap-3">
          <h3 id={`stuck-${report.key || "unassigned"}`} className="text-lg font-semibold">
            Stuck ({report.stuck.length})
          </h3>
          <StuckTable items={report.stuck} />
        </section>
      )}

      {report.needsDate.length > 0 && (
        <section aria-labelledby={`nodate-${report.key || "unassigned"}`} className="flex flex-col gap-3">
          <h3
            id={`nodate-${report.key || "unassigned"}`}
            className="flex items-center gap-2 text-lg font-semibold"
          >
            <CalendarX2 className="size-5 text-muted-foreground" aria-hidden />
            No status date ({report.needsDate.length})
          </h3>
          <p className="text-sm text-muted-foreground">
            The tool cannot tell how long these candidates have been waiting.
          </p>
          <NeedsDateTable items={report.needsDate} />
        </section>
      )}

      <p className="text-sm text-muted-foreground">
        Not stuck: {report.waitingCount} still within their time limit, {report.closedCount} closed.
      </p>
    </div>
  );
}

function useShowAll(total: number) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? total : Math.min(total, PAGE_SIZE);
  return { visible, hidden: total - visible, showAll: () => setShowAll(true) };
}

function ShowAllButton({ total, hidden, onClick }: { total: number; hidden: number; onClick: () => void }) {
  if (hidden <= 0) return null;
  return (
    <div className="flex justify-center print:hidden">
      <Button variant="outline" onClick={onClick}>
        Show all {total}
      </Button>
    </div>
  );
}

function daysBadgeClass(days: number): string {
  if (days >= 14) return "bg-red-100 text-red-900 border-red-200";
  if (days >= 7) return "bg-amber-200 text-amber-950 border-amber-300";
  return "bg-amber-50 text-amber-900 border-amber-200";
}

function CandidateCell({ app }: { app: ClassifiedApplication }) {
  return (
    <div className="flex min-w-40 flex-col gap-0.5">
      <span className="font-medium">{app.name || <em className="text-muted-foreground">No name</em>}</span>
      {app.job && <span className="text-muted-foreground">{app.job}</span>}
      {app.otherApplications.length > 0 && (
        <span className="text-xs text-muted-foreground">
          Also applied:{" "}
          {app.otherApplications
            .map((o) => `${o.job} (${o.manager || "no hiring manager"}): ${o.status}`)
            .join("; ")}
        </span>
      )}
      {app.mergedRows.length > 0 && (
        <span className="text-xs text-muted-foreground">
          merged {app.mergedRows.length === 1 ? "row" : "rows"} {app.mergedRows.join(", ")}
        </span>
      )}
    </div>
  );
}

function StatusCell({ app }: { app: ClassifiedApplication }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span>{app.status || <em className="text-muted-foreground">No status</em>}</span>
      {app.unknownStatus && (
        <span className="text-xs text-amber-800">status not recognised</span>
      )}
    </div>
  );
}

function StuckTable({ items }: { items: ClassifiedApplication[] }) {
  const { visible, hidden, showAll } = useShowAll(items.length);
  return (
    <>
      <div className="rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="px-4">Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Why they&apos;re stuck</TableHead>
              <TableHead>Days waiting</TableHead>
              <TableHead className="pr-4">Next action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.slice(0, visible).map((app) => {
              const v = app.verdict;
              const days = v.kind === "stuck" ? v.days : 0;
              return (
                <TableRow key={app.id + app.row} data-testid="stuck-row" className="align-top break-inside-avoid">
                  <TableCell className="px-4 py-3 whitespace-normal">
                    <CandidateCell app={app} />
                  </TableCell>
                  <TableCell className="py-3 whitespace-normal">
                    <StatusCell app={app} />
                  </TableCell>
                  <TableCell className="min-w-48 py-3 whitespace-normal">
                    {v.kind === "stuck" ? v.reason : ""}
                  </TableCell>
                  <TableCell className="py-3">
                    {v.kind === "stuck" && (
                      <Badge
                        variant="outline"
                        className={cn("h-6 px-2.5 text-sm", daysBadgeClass(days))}
                        title={`Limit is ${plural(v.thresholdDays, "day")}`}
                      >
                        {plural(days, "day")}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="min-w-48 py-3 pr-4 whitespace-normal">
                    {v.kind === "stuck" ? v.nextAction : ""}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <ShowAllButton total={items.length} hidden={hidden} onClick={showAll} />
    </>
  );
}

function NeedsDateTable({ items }: { items: ClassifiedApplication[] }) {
  const { visible, hidden, showAll } = useShowAll(items.length);
  return (
    <>
      <div className="rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="px-4">Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>What&apos;s wrong</TableHead>
              <TableHead className="pr-4">Next action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.slice(0, visible).map((app) => {
              const v = app.verdict;
              return (
                <TableRow key={app.id + app.row} data-testid="needs-date-row" className="align-top break-inside-avoid">
                  <TableCell className="px-4 py-3 whitespace-normal">
                    <CandidateCell app={app} />
                  </TableCell>
                  <TableCell className="py-3 whitespace-normal">
                    <StatusCell app={app} />
                  </TableCell>
                  <TableCell className="min-w-48 py-3 whitespace-normal">
                    <div className="flex flex-col gap-0.5">
                      <span>{v.kind === "needsDate" ? v.reason : ""}</span>
                      {app.rawStatusDate.trim() && (
                        <span className="text-xs text-muted-foreground">
                          Date in the file: &ldquo;{app.rawStatusDate}&rdquo; (row {app.row})
                        </span>
                      )}
                      {!app.rawStatusDate.trim() && (
                        <span className="text-xs text-muted-foreground">Row {app.row}</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="min-w-48 py-3 pr-4 whitespace-normal">
                    {v.kind === "needsDate" ? v.nextAction : ""}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <ShowAllButton total={items.length} hidden={hidden} onClick={showAll} />
    </>
  );
}
