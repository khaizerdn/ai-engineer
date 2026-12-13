"use client";

import type { ClassifiedApplication } from "@/core/types";
import { nextActionText, scoreText, statusDateText, whyText } from "@/core/table";
import { Avatar } from "@/components/Avatar";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { daysBadge, statusDot, TYPE_LABELS, TYPE_TAG } from "@/lib/look";

const Empty = () => <span className="text-zinc-400">—</span>;

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("min-w-0", wide && "sm:col-span-2")}>
      <dt className="text-xs font-medium text-zinc-500">{label}</dt>
      <dd className="mt-1 break-words text-zinc-900">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-zinc-100 px-5 py-4">
      <h3 className="mb-3 text-xs font-semibold tracking-wide text-zinc-400 uppercase">{title}</h3>
      {children}
    </section>
  );
}

/** Everything known about one candidate, with nothing cut off. */
function Details({ app }: { app: ClassifiedApplication }) {
  const v = app.verdict;
  const badge = daysBadge(app);
  const date = statusDateText(app);
  const next = nextActionText(app);
  const score = scoreText(app);
  const dateUnreadable = app.statusDate === null && app.rawStatusDate.trim() !== "";

  const dataNotes: string[] = [];
  if (app.unknownStatus) {
    dataNotes.push(
      app.status === "(no status)"
        ? "The file has no status for this candidate, so the general time limit was used."
        : `"${app.status}" isn't a status the rules know, so the general time limit was used.`,
    );
  }
  if (dateUnreadable) dataNotes.push(`The status date "${app.rawStatusDate.trim()}" couldn't be read as a date.`);
  if (app.mergedRows.length) {
    dataNotes.push(
      `Merged with spreadsheet ${app.mergedRows.length === 1 ? "row" : "rows"} ${app.mergedRows.join(", ")}, which described the same application.`,
    );
  }

  return (
    <>
      <header className="flex items-start gap-3 px-5 pt-5 pb-4 pr-12">
        <Avatar name={app.name} size="lg" />
        <div className="min-w-0 flex-1">
          <DialogTitle className="break-words">{app.name}</DialogTitle>
          <DialogDescription className="break-all">{app.email || "No email in the file"}</DialogDescription>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={cn("inline-flex rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset", TYPE_TAG[v.kind])}>
              {TYPE_LABELS[v.kind]}
            </span>
            {v.kind !== "closed" && (
              <span className={cn("inline-flex rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums", badge.className)}>
                {v.kind === "stuck" || v.kind === "waiting" ? `Waiting ${badge.text}` : badge.text}
              </span>
            )}
            <span className="text-xs text-zinc-400">Spreadsheet row {app.row}</span>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {(v.kind === "stuck" || v.kind === "needsDate") && (
          <div
            className={cn(
              "mx-5 mb-4 rounded-lg px-4 py-3",
              v.kind === "stuck" ? "bg-red-50 text-red-900" : "bg-amber-50 text-amber-900",
            )}
          >
            <p className="font-medium">{next}</p>
            <p className="mt-1 text-sm opacity-80">{whyText(app)}</p>
          </div>
        )}

        <Section title="Application">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
            <Field label="Job title">{app.job || <Empty />}</Field>
            <Field label="Hiring manager">
              {app.manager ? (
                <span className="flex items-center gap-2">
                  <Avatar name={app.manager} size="sm" />
                  {app.manager}
                </span>
              ) : (
                <span className="text-zinc-400 italic">Unassigned</span>
              )}
            </Field>
            <Field label="Status">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", statusDot(app.status))} />
                {app.status}
              </span>
            </Field>
            <Field label="Status date">
              {date ? (
                <span className={cn("tabular-nums", dateUnreadable && "text-amber-700 italic")}>{date}</span>
              ) : (
                <Empty />
              )}
            </Field>
            <Field label="Assessment score">{score ? <span className="tabular-nums">{score}</span> : <Empty />}</Field>
            {(v.kind === "waiting" || v.kind === "closed") && <Field label="Why">{whyText(app)}</Field>}
          </dl>
        </Section>

        {app.otherApplications.length > 0 && (
          <Section title={`Also applied (${app.otherApplications.length})`}>
            <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
              {app.otherApplications.map((o, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
                  <div className="min-w-0">
                    <p className="font-medium text-zinc-900">{o.job || "Another job"}</p>
                    <p className="text-xs text-zinc-500">{o.manager || "No hiring manager"}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-zinc-700">
                    <span aria-hidden className={cn("size-1.5 rounded-full", statusDot(o.status))} />
                    {o.status || "No status"}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {dataNotes.length > 0 && (
          <Section title="Notes about the data">
            <ul className="list-disc space-y-1 pl-5 text-zinc-700">
              {dataNotes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </>
  );
}

interface CandidateDetailsProps {
  /** The candidate to show. Kept after closing so the content stays put while the modal fades out. */
  app: ClassifiedApplication | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CandidateDetails({ app, open, onOpenChange }: CandidateDetailsProps) {
  return (
    <Dialog open={open && app !== null} onOpenChange={onOpenChange}>
      <DialogContent data-testid="candidate-details">{app && <Details app={app} />}</DialogContent>
    </Dialog>
  );
}
