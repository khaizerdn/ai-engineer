"use client";

import { useMemo, useState } from "react";
import { FileCode, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import {
  buildEmailDraft,
  buildGmailCompose,
  htmlFileName,
  type AnalysisResult,
  type ClassifiedApplication,
  type DayNumber,
  type ManagerReport,
} from "@/core";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { downloadBytes } from "@/lib/download";
import { buildExportPage, HTML_MIME } from "@/lib/export-page";
import type { TypeFilter } from "@/components/ResultsView";
import { createGmailDraft, gmailDraftUrl, gmailEnabled, GmailError, requestGmailToken } from "@/lib/gmail";

interface EmailActionsProps {
  /** Which button to show: the toolbar places them separately on a phone. */
  part: "send" | "download";
  /** The manager to email, or null when there is no one to email (e.g. "All managers"): then "Send in Gmail" is greyed out. */
  report: ManagerReport | null;
  /** Who the table is for, used in the page's title and file name: a manager's name or "All managers". */
  scopeName: string;
  /** The rows in the table right now. The email lists exactly these. */
  rows: ClassifiedApplication[];
  /** The managers in view. The exported page holds every candidate of theirs, with the filters. */
  scope: ManagerReport[];
  /** The type filter on screen; the exported page opens on it. */
  filter: TypeFilter;
  /** The manager chosen in the dropdown ("" for all); the exported page opens on it. */
  selectedManager: string;
  /** The whole analysis; the exported page is this screen with only the managers in view. */
  result: AnalysisResult;
  asOf: DayNumber;
  /** Start of the file name, e.g. "Stuck candidates". */
  fileLabel: string;
}

/** Open a page in a new tab. Returns the tab, or null if the browser blocked it. */
function openTab(url: string): Window | null {
  const tab = window.open(url, "_blank");
  if (tab) tab.opener = null;
  return tab;
}

export function EmailActions({
  part,
  report,
  scopeName,
  rows,
  scope,
  filter,
  selectedManager,
  result,
  asOf,
  fileLabel,
}: EmailActionsProps) {
  const draft = useMemo(() => (report ? buildEmailDraft(report, rows, { asOf }) : null), [report, rows, asOf]);
  const fileName = htmlFileName(scopeName, asOf, fileLabel);
  const [busy, setBusy] = useState(false);

  /** The exported page as bytes: this very screen, frozen, with everyone in view and the same filters. */
  async function page(): Promise<Uint8Array> {
    const html = await buildExportPage({
      title: `Stuck candidates – ${scopeName}`,
      result,
      managers: scope,
      manager: selectedManager,
      type: filter,
    });
    return new TextEncoder().encode(html);
  }

  function pageFailed(error: unknown) {
    toast.error("The page could not be made", {
      description: error instanceof Error ? error.message : "Something went wrong. Reload and try again.",
    });
  }

  /** With Gmail connected: save the formatted email as a draft with the page attached, then open it. */
  async function saveDraft() {
    if (!report || !draft) return;
    setBusy(true);
    try {
      const token = await requestGmailToken();
      const { messageId } = await createGmailDraft(token, draft, [{ fileName, mimeType: HTML_MIME, data: await page() }]);
      const url = gmailDraftUrl(messageId);
      const description = `${fileName} is attached. Add the recipient, check it and click Send.`;
      if (openTab(url)) {
        toast.success(`Draft for ${report.name} saved in Gmail`, { description });
      } else {
        toast.success(`Draft for ${report.name} saved in Gmail`, {
          description,
          action: { label: "Open draft", onClick: () => openTab(url) },
          duration: 20000,
        });
      }
    } catch (error) {
      toast.error("The draft was not saved", {
        description: error instanceof GmailError ? error.message : "Something went wrong talking to Gmail.",
      });
    } finally {
      setBusy(false);
    }
  }

  /**
   * Without Gmail connected: open Gmail's compose window with the subject and summary filled in.
   * A link can't carry a file, so the page with the list downloads for her to drag into the email.
   */
  async function compose() {
    if (!report) return;
    const { url } = buildGmailCompose(report, rows, asOf);
    // Open Gmail first, while the click still counts: the browser blocks pop-ups opened later.
    const tab = openTab(url);
    let downloaded = false;
    try {
      downloadBytes(await page(), fileName, HTML_MIME);
      downloaded = true;
    } catch (error) {
      pageFailed(error);
    }
    if (!tab) {
      toast.error("Your browser blocked the Gmail window", {
        description: "Allow pop-ups for this page, then try again.",
        action: { label: "Open Gmail", onClick: () => openTab(url) },
        duration: 20000,
      });
      return;
    }
    toast.success(`Opened in Gmail for ${report.name}`, {
      description: downloaded
        ? `The email has the summary. Drag ${fileName} (the list) from your downloads into it, add the recipient and click Send.`
        : "The email has the summary. Add the recipient and click Send.",
      duration: 20000,
    });
  }

  async function downloadPage() {
    try {
      downloadBytes(await page(), fileName, HTML_MIME);
    } catch (error) {
      pageFailed(error);
      return;
    }
    toast.success("Page downloaded", {
      description: `${fileName}: open it in any browser. It looks and works like this page.`,
    });
  }

  // Why there is no one to email, shown on hover over the greyed-out button.
  const gmailHint = !report
    ? scopeName === "All managers"
      ? "Pick a hiring manager to email them their list"
      : `Nobody needs following up for ${scopeName}`
    : rows.length === 0
      ? "No candidates in this view"
      : undefined;

  if (part === "download") {
    return (
      <Button
        data-testid="download-page"
        variant="outline"
        className="size-9 rounded-lg px-0 sm:w-auto sm:px-3.5"
        onClick={downloadPage}
        disabled={scope.length === 0}
        aria-label="Download page"
        title="Download this table as one web page (.html) with the same filters, to open in any browser"
      >
        <FileCode aria-hidden />
        <span className="hidden sm:inline">Download page</span>
      </Button>
    );
  }

  return (
    // The wrapper carries the hint: a disabled button ignores the mouse.
    <span title={gmailHint} className={cn("inline-flex print:hidden", gmailHint && "cursor-not-allowed")}>
      <Button
        data-testid="open-gmail"
        className="h-9 rounded-lg bg-zinc-900 px-3.5 text-white hover:bg-zinc-800"
        onClick={gmailEnabled ? saveDraft : compose}
        disabled={!report || rows.length === 0 || busy}
        aria-describedby={gmailHint ? "open-gmail-hint" : undefined}
      >
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Mail aria-hidden />}
        {busy ? "Saving draft…" : "Send in Gmail"}
      </Button>
      {gmailHint && (
        <span id="open-gmail-hint" className="sr-only">
          {gmailHint}
        </span>
      )}
    </span>
  );
}
