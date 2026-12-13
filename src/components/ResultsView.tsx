"use client";

import { useState } from "react";
import { FileText, Inbox, Settings as SettingsIcon, Upload } from "lucide-react";
import type { AnalysisResult } from "@/core/types";
import { formatDay } from "@/core/dates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataReport } from "@/components/DataReport";
import { ManagerList } from "@/components/ManagerList";
import { GmailAllDrafts } from "@/components/GmailAllDrafts";
import { gmailEnabled } from "@/lib/gmail";
import { plural } from "@/lib/text";

interface ResultsViewProps {
  result: AnalysisResult;
  senderName: string;
  /** Text in the date box, as YYYY-MM-DD. */
  asOfText: string;
  onAsOfTextChange: (value: string) => void;
  onOpenSettings: () => void;
  onLoadAnother: () => void;
}

function tabValue(key: string, isUnassigned: boolean) {
  return isUnassigned ? "unassigned" : key;
}

export function ResultsView({
  result,
  senderName,
  asOfText,
  onAsOfTextChange,
  onOpenSettings,
  onLoadAnother,
}: ResultsViewProps) {
  const managers = result.managers;
  const totalStuck = managers.reduce((n, m) => n + m.stuck.length, 0);
  const totalNoDate = managers.reduce((n, m) => n + m.needsDate.length, 0);
  const named = managers.filter((m) => !m.isUnassigned);
  const namedWithStuck = named.filter((m) => m.stuck.length > 0).length;
  const unassigned = managers.find((m) => m.isUnassigned);
  const attention = result.issues.filter((i) => i.level !== "info").length;
  const nothingToSend = managers.length === 0 || totalStuck + totalNoDate === 0;

  const [selected, setSelected] = useState<string>("");
  const values = managers.map((m) => tabValue(m.key, m.isUnassigned));
  const active = values.includes(selected) ? selected : (values[0] ?? "");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between print:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate font-medium" title={result.fileName}>
            {result.fileName}
          </span>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="as-of">Count days up to</Label>
            <Input
              id="as-of"
              type="date"
              value={asOfText}
              onChange={(e) => onAsOfTextChange(e.target.value)}
              className="h-9 w-44"
            />
          </div>
          <Button variant="outline" size="lg" onClick={onOpenSettings}>
            <SettingsIcon aria-hidden />
            Settings
          </Button>
          <Button variant="outline" size="lg" onClick={onLoadAnother}>
            <Upload aria-hidden />
            Load another file
          </Button>
        </div>
      </header>

      <div data-testid="summary" aria-live="polite" className="flex flex-col gap-1 print:hidden">
        <p className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {nothingToSend || totalStuck === 0
            ? "No stuck candidates this week."
            : namedWithStuck === 0
              ? `${plural(totalStuck, "stuck candidate")}, none with a hiring manager.`
              : `${plural(totalStuck, "stuck candidate")} across ${plural(namedWithStuck, "hiring manager")}.`}
        </p>
        <p className="text-muted-foreground">
          Counting days up to {formatDay(result.asOf)}.
          {unassigned && unassigned.stuck.length > 0 && namedWithStuck > 0 &&
            ` ${unassigned.stuck.length} of the stuck candidates ${unassigned.stuck.length === 1 ? "has" : "have"} no hiring manager.`}
          {totalNoDate > 0 && ` ${plural(totalNoDate, "more candidate")} ${totalNoDate === 1 ? "has" : "have"} no status date.`}
        </p>
        {attention > 0 && (
          <p>
            <a href="#data-report" className="font-medium text-primary underline underline-offset-3">
              {attention === 1 ? "1 thing" : `${attention} things`} in this file{" "}
              {attention === 1 ? "needs" : "need"} your attention
            </a>
          </p>
        )}
      </div>

      {nothingToSend ? (
        <div
          data-testid="nothing-to-send"
          className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-12 text-center"
        >
          <Inbox className="size-10 text-primary" aria-hidden />
          <p className="text-xl font-semibold">Nothing to send this week</p>
          <p className="max-w-md text-muted-foreground">
            {managers.length === 0
              ? "The file has no candidates the tool could use. The notes below explain why."
              : result.reconciliation.waiting > 0
                ? "Every open candidate is still within their time limit. No emails are needed."
                : "Nobody in this file is waiting on the company. No emails are needed."}
          </p>
        </div>
      ) : (
        <>
          {gmailEnabled && <GmailAllDrafts managers={managers} asOf={result.asOf} senderName={senderName} />}
          <Tabs value={active} onValueChange={setSelected} className="gap-0">
            <div className="overflow-x-auto pb-1 print:hidden">
              <TabsList className="h-auto! min-h-11 w-max">
                {managers.map((m) => {
                  const value = tabValue(m.key, m.isUnassigned);
                  const count = m.stuck.length + m.needsDate.length;
                  return (
                    <TabsTrigger
                      key={value}
                      value={value}
                      data-testid={`manager-tab-${value}`}
                      className="h-9 flex-none gap-2 px-3 text-sm"
                    >
                      {m.name}
                      <Badge
                        variant={count > 0 ? "default" : "secondary"}
                        aria-label={`${count} to follow up`}
                      >
                        {count}
                      </Badge>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </div>
            {managers.map((m) => {
              const value = tabValue(m.key, m.isUnassigned);
              return (
                <TabsContent key={value} value={value}>
                  <ManagerList
                    key={value}
                    report={m}
                    asOf={result.asOf}
                    senderName={senderName}
                    onOpenSettings={onOpenSettings}
                  />
                </TabsContent>
              );
            })}
          </Tabs>
        </>
      )}

      <DataReport result={result} />
    </div>
  );
}
