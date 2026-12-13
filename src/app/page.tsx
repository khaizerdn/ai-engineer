"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { OctagonX } from "lucide-react";
import { toast } from "sonner";
import {
  analyzeFile,
  dayFromISO,
  dayToISO,
  todayDay,
  type AnalysisFailure,
  type AnalysisOutcome,
  type DayNumber,
} from "@/core";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { IssueList } from "@/components/DataReport";
import { ResultsView } from "@/components/ResultsView";
import { SettingsSheet } from "@/components/SettingsSheet";
import { UploadDropzone } from "@/components/UploadDropzone";
import { applySettings, loadSettings, saveSettings, type Settings } from "@/lib/settings";

/** The Monday the sample file was exported. */
const SAMPLE_AS_OF = "2026-11-30";
const SAMPLE_URL = "/sample_export.csv";

interface LoadedFile {
  bytes: Uint8Array;
  fileName: string;
  /** Changes on every load, so the results screen starts fresh. */
  loadId: number;
}

function unexpectedFailure(fileName: string): AnalysisFailure {
  return {
    ok: false,
    fileName,
    title: "Something went wrong reading this file",
    message:
      "The tool could not finish reading this file. Try exporting it again from your hiring system, or choose another file.",
    issues: [],
  };
}

export default function Home() {
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [asOfText, setAsOfText] = useState("");
  const [asOf, setAsOf] = useState<DayNumber | null>(null);
  // Only read on the computer; the start screen does not show settings, so there is no flash.
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Typing in Settings stays smooth on big files: the lists catch up a moment later.
  const deferredSettings = useDeferredValue(settings);
  const rules = useMemo(() => applySettings(deferredSettings), [deferredSettings]);

  const outcome: AnalysisOutcome | null = useMemo(() => {
    if (!file || asOf === null) return null;
    try {
      return analyzeFile(file.bytes, file.fileName, { asOf, rules });
    } catch (error) {
      console.error(error);
      return unexpectedFailure(file.fileName);
    }
  }, [file, asOf, rules]);

  function load(bytes: Uint8Array, fileName: string, day: DayNumber) {
    setFile((prev) => ({ bytes, fileName, loadId: (prev?.loadId ?? 0) + 1 }));
    setAsOf(day);
    setAsOfText(dayToISO(day));
  }

  async function handleFile(picked: File) {
    setBusy(true);
    try {
      const bytes = new Uint8Array(await picked.arrayBuffer());
      load(bytes, picked.name, todayDay());
    } catch {
      toast.error("Could not open that file", {
        description: "It may have been moved or still be downloading. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleTrySample() {
    setBusy(true);
    try {
      const response = await fetch(SAMPLE_URL);
      if (!response.ok) throw new Error(String(response.status));
      const bytes = new Uint8Array(await response.arrayBuffer());
      load(bytes, "sample_export.csv", dayFromISO(SAMPLE_AS_OF)!);
    } catch {
      toast.error("Could not load the sample file", { description: "Please refresh the page and try again." });
    } finally {
      setBusy(false);
    }
  }

  function handleAsOfText(value: string) {
    setAsOfText(value);
    const day = dayFromISO(value);
    if (day !== null) setAsOf(day);
  }

  function updateSettings(next: Settings) {
    setSettings(next);
    saveSettings(next);
  }

  function reset() {
    setFile(null);
    setAsOf(null);
    setAsOfText("");
    setSettingsOpen(false);
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8 sm:px-6 sm:py-12 print:max-w-none print:p-0">
      {!outcome && (
        <div className="flex flex-1 items-center">
          <UploadDropzone onFile={handleFile} onTrySample={handleTrySample} busy={busy} />
        </div>
      )}

      {outcome && !outcome.ok && (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-6" data-testid="failure">
          <h1 className="text-2xl font-semibold tracking-tight">Stuck candidates</h1>
          <Alert variant="destructive" className="gap-1 p-4">
            <OctagonX aria-hidden />
            <AlertTitle className="text-base">{outcome.title}</AlertTitle>
            <AlertDescription className="text-foreground">
              <p>{outcome.message}</p>
              {outcome.fileName && <p className="mt-2 text-muted-foreground">File: {outcome.fileName}</p>}
            </AlertDescription>
          </Alert>
          {outcome.issues.some((i) => i.message !== outcome.message) && (
            <div className="rounded-xl border bg-card p-4 text-sm">
              <IssueList issues={outcome.issues.filter((i) => i.message !== outcome.message)} />
            </div>
          )}
          <div>
            <Button size="lg" className="h-10 px-4" onClick={reset}>
              Choose another file
            </Button>
          </div>
        </div>
      )}

      {outcome && outcome.ok && (
        <>
          <ResultsView
            key={file?.loadId}
            result={outcome}
            senderName={settings.senderName}
            asOfText={asOfText}
            onAsOfTextChange={handleAsOfText}
            onOpenSettings={() => setSettingsOpen(true)}
            onLoadAnother={reset}
          />
          <SettingsSheet
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            managerNames={outcome.managers.filter((m) => !m.isUnassigned).map((m) => m.name)}
            settings={settings}
            onChange={updateSettings}
          />
        </>
      )}
    </main>
  );
}
