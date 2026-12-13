import { CircleAlert, CircleCheck, Info, OctagonX, TriangleAlert } from "lucide-react";
import type { AnalysisResult, FieldKey, Issue, Reconciliation } from "@/core/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { num, plural, rowList } from "@/lib/text";
import { cn } from "@/lib/utils";

const FIELD_LABELS: Record<FieldKey, string> = {
  name: "candidate name",
  email: "email",
  job: "job title",
  manager: "hiring manager",
  status: "status",
  statusDate: "status date",
  score: "assessment score",
};

const LEVEL_LABEL: Record<Issue["level"], string> = {
  error: "Problem",
  warning: "Check this",
  info: "Note",
};

function LevelIcon({ level }: { level: Issue["level"] }) {
  const common = "mt-0.5 size-5 shrink-0";
  if (level === "error") return <OctagonX className={`${common} text-destructive`} aria-hidden />;
  if (level === "warning") return <TriangleAlert className={`${common} text-amber-600`} aria-hidden />;
  return <Info className={`${common} text-muted-foreground`} aria-hidden />;
}

export function reconciliationSentence(r: Reconciliation): string {
  return (
    `${plural(r.rowsRead, "row")} read: ` +
    `${plural(r.blankRowsSkipped, "blank row")} skipped, ` +
    `${num(r.unusableRows)} unusable, ` +
    `${plural(r.duplicateRowsMerged, "duplicate row")} merged, ` +
    `${plural(r.applications, "application")} ` +
    `(${num(r.stuck)} stuck, ${num(r.needsDate)} no date, ${num(r.waiting)} still within limit, ${num(r.closed)} closed).`
  );
}

export function IssueList({ issues }: { issues: Issue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="flex flex-col divide-y">
      {issues.map((issue, i) => (
        <li key={`${issue.code}-${i}`} className="flex gap-3 py-3 first:pt-0 last:pb-0">
          <LevelIcon level={issue.level} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="font-medium">
              <span className="sr-only">{LEVEL_LABEL[issue.level]}: </span>
              {issue.message}
            </p>
            {issue.action && <p className="text-muted-foreground">What the tool did: {issue.action}</p>}
            {issue.rows && issue.rows.length > 0 && (
              <p className="text-xs text-muted-foreground" title={`Rows ${issue.rows.join(", ")}`}>
                In the spreadsheet: {rowList(issue.rows)}
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function DataReport({ result, className }: { result: AnalysisResult; className?: string }) {
  const { issues, reconciliation: r, columns, dateOrder } = result;
  const used = (Object.entries(columns.fields) as [FieldKey, number][])
    .filter(([, index]) => index !== undefined)
    .sort((a, b) => a[1] - b[1])
    .map(([field, index]) => ({ field, header: columns.headers[index] ?? "" }));

  return (
    <Card id="data-report" data-testid="data-report" className={cn("scroll-mt-6 print:hidden", className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          About this file
          <Badge variant={issues.length ? "secondary" : "outline"}>
            {issues.length === 0 ? "no issues" : plural(issues.length, "note")}
          </Badge>
        </CardTitle>
        <CardDescription>What the tool found in the file and what it did about it.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6 text-sm">
        {issues.length > 0 ? (
          <IssueList issues={issues} />
        ) : (
          <p className="text-muted-foreground">Nothing unusual in this file.</p>
        )}

        <div
          data-testid="reconciliation"
          className={`flex items-start gap-2 rounded-lg border p-3 ${
            r.balanced ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-red-200 bg-red-50 text-red-950"
          }`}
        >
          {r.balanced ? (
            <CircleCheck className="mt-0.5 size-5 shrink-0 text-emerald-700" aria-hidden />
          ) : (
            <CircleAlert className="mt-0.5 size-5 shrink-0 text-red-700" aria-hidden />
          )}
          <div className="flex flex-col gap-0.5">
            <p>{reconciliationSentence(r)}</p>
            <p className="text-xs">
              {r.balanced
                ? "Every row is accounted for."
                : "These numbers do not add up, so some rows may be missing from the lists. Please check the file by hand this week."}
            </p>
          </div>
        </div>

        <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">Columns used</dt>
          <dd>
            {used.length
              ? used
                  .map((u) =>
                    u.header.trim().toLowerCase() === FIELD_LABELS[u.field]
                      ? u.header
                      : `${u.header} (${FIELD_LABELS[u.field]})`,
                  )
                  .join(", ")
              : "None"}
          </dd>
          <dt className="text-muted-foreground">Columns ignored</dt>
          <dd>{columns.unknown.length ? columns.unknown.join(", ") : "None"}</dd>
          <dt className="text-muted-foreground">Dates like 03/04/2026</dt>
          <dd>
            Read {dateOrder.used === "MDY" ? "month first (March 4)" : "day first (3 April)"},{" "}
            {dateOrder.source === "file" ? "worked out from the file" : "from Settings"}
          </dd>
        </dl>
      </CardContent>
    </Card>
  );
}
