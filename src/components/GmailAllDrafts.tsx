"use client";

import { useState } from "react";
import { Loader2, MailPlus } from "lucide-react";
import { toast } from "sonner";
import {
  buildEmailDraft,
  htmlFileName,
  type AnalysisResult,
  type ClassifiedApplication,
  type DayNumber,
  type ManagerReport,
} from "@/core";
import { Button } from "@/components/ui/button";
import { createGmailDraft, GMAIL_DRAFTS_URL, GmailError, requestGmailToken } from "@/lib/gmail";
import { plural } from "@/lib/text";
import { buildExportPage, HTML_MIME } from "@/lib/export-page";
import type { TypeFilter } from "@/components/ResultsView";

interface GmailAllDraftsProps {
  managers: ManagerReport[];
  /** The table rows for one manager, with the type filter on screen applied. Listed in the email. */
  rowsFor: (manager: ManagerReport) => ClassifiedApplication[];
  asOf: DayNumber;
  /** Start of each file name, e.g. "Stuck candidates". */
  fileLabel: string;
  /** The type filter on screen; each attached page opens on it. */
  filter: TypeFilter;
  /** The whole analysis; each attached page is the results screen with only that manager in it. */
  result: AnalysisResult;
}

function message(error: unknown): string {
  return error instanceof GmailError || error instanceof Error ? error.message : "Something went wrong talking to Gmail.";
}

/** One click: a draft for every manager with someone to follow up, saved in the user's own Gmail. */
export function GmailAllDrafts({ managers, rowsFor, asOf, fileLabel, filter, result }: GmailAllDraftsProps) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const withWork = managers.filter((m) => m.stuck.length + m.needsDate.length > 0);

  async function createAll() {
    const drafts = withWork.map((m) => ({
      manager: m,
      name: m.name,
      draft: buildEmailDraft(m, rowsFor(m), { asOf }),
    }));
    if (!drafts.length) return;

    let token: string;
    try {
      token = await requestGmailToken();
    } catch (error) {
      toast.error("No drafts were saved", { description: message(error) });
      return;
    }

    const failed: { name: string; reason: string }[] = [];
    let saved = 0;
    setProgress({ done: 0, total: drafts.length });
    for (const [i, { manager, name, draft }] of drafts.entries()) {
      try {
        // A page with only this manager in it: it opens on them, and holds nobody else's candidates.
        const html = await buildExportPage({ title: `Stuck candidates – ${name}`, result, managers: [manager], manager: "", type: filter });
        const data = new TextEncoder().encode(html);
        await createGmailDraft(token, draft, [{ fileName: htmlFileName(name, asOf, fileLabel), mimeType: HTML_MIME, data }]);
        saved++;
      } catch (error) {
        failed.push({ name, reason: message(error) });
      }
      setProgress({ done: i + 1, total: drafts.length });
    }
    setProgress(null);

    const openDrafts = { label: "Open Gmail drafts", onClick: () => window.open(GMAIL_DRAFTS_URL, "_blank", "noopener") };
    const addressNote = " Add the recipient to each one before sending.";

    if (!failed.length) {
      toast.success(`${plural(saved, "draft")} saved in your Gmail`, {
        description: `Each has the manager's list attached as a page to open in a browser. Check each one and click Send.${addressNote}`,
        action: openDrafts,
        duration: 15000,
      });
    } else {
      toast.error(`Saved ${saved} of ${drafts.length} drafts`, {
        description: `Not saved: ${failed.map((f) => f.name).join(", ")}. ${failed[0].reason} You can use "Send in Gmail" on ${failed.length === 1 ? "that tab" : "those tabs"}.${addressNote}`,
        action: saved > 0 ? openDrafts : undefined,
        duration: 20000,
      });
    }
  }

  if (!withWork.length) return null;
  const busy = progress !== null;

  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
      <p className="text-sm text-muted-foreground">
        Save {withWork.length === 1 ? "the email" : `all ${withWork.length} emails`} as drafts in your Gmail. You
        still check and send each one yourself.
      </p>
      <Button data-testid="gmail-all-drafts" size="lg" className="h-10 px-4" onClick={createAll} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : <MailPlus aria-hidden />}
        {busy ? `Saving ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…` : "Create all drafts in Gmail"}
      </Button>
    </div>
  );
}
