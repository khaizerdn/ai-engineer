"use client";

import { useState } from "react";
import { CircleAlert, CircleCheck, FileText } from "lucide-react";
import { fileSummary, type AnalysisResult } from "@/core";
import { IssueList, reconciliationSentence } from "@/components/DataReport";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { plural } from "@/lib/text";
import { cn } from "@/lib/utils";

/**
 * One line between the toolbar and the table: how many rows the file had, how many became
 * candidates, and what happened to the rest (merged, skipped, left out). Details opens every
 * note the tool made about the file.
 */
export function FileSummaryBar({ result }: { result: AnalysisResult }) {
  const [open, setOpen] = useState(false);
  const { parts, balanced } = fileSummary(result);
  const { issues, columns, dateOrder } = result;

  return (
    <div
      data-testid="file-summary"
      className="flex items-start gap-2 border-b border-zinc-200 bg-zinc-50/60 px-4 py-2 text-sm text-zinc-600 sm:items-center sm:gap-3 sm:px-6 print:hidden"
    >
      <FileText aria-hidden className="mt-0.5 size-4 shrink-0 text-zinc-400 sm:mt-0" />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0">
          <span className="font-medium text-zinc-900">About this file: </span>
          {parts.join(" · ")}
        </p>
        <span
          data-testid="file-summary-check"
          className={cn("flex items-center gap-1", balanced ? "text-emerald-700" : "font-medium text-red-700")}
        >
          {balanced ? <CircleCheck aria-hidden className="size-4" /> : <CircleAlert aria-hidden className="size-4" />}
          {balanced ? "Every row accounted for" : "Some rows may be missing: check the file by hand"}
        </span>
        {issues.length > 0 && (
          <button
            type="button"
            data-testid="file-summary-details"
            onClick={() => setOpen(true)}
            className="-mx-2 ml-auto rounded-md px-2 py-0.5 font-medium whitespace-nowrap text-sky-700 hover:bg-sky-50 hover:text-sky-900"
          >
            Details ({plural(issues.length, "note")})
          </button>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="file-details" className="max-h-[85dvh] sm:max-w-2xl">
          <header className="border-b px-6 pt-5 pb-4 pr-12">
            <DialogTitle className="text-lg">About this file</DialogTitle>
            <DialogDescription className="mt-1">
              What the tool found in {result.fileName} and what it did about it.
            </DialogDescription>
          </header>
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 text-sm">
            <IssueList issues={issues} />
            <dl className="grid gap-x-4 gap-y-2 border-t pt-4 sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">Every row</dt>
              <dd>{reconciliationSentence(result.reconciliation)}</dd>
              <dt className="text-muted-foreground">Columns not used</dt>
              <dd>{columns.unknown.length ? columns.unknown.join(", ") : "None"}</dd>
              <dt className="text-muted-foreground">Dates like 03/04/2026</dt>
              <dd>
                Read {dateOrder.used === "MDY" ? "month first (March 4)" : "day first (3 April)"},{" "}
                {dateOrder.source === "file" ? "worked out from the file" : "from Settings"}
              </dd>
            </dl>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
