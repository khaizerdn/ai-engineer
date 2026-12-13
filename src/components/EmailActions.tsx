"use client";

import { useMemo } from "react";
import { Copy, Download, Info } from "lucide-react";
import { toast } from "sonner";
import { buildEmailDraft, buildEml, type DayNumber, type ManagerReport } from "@/core";
import { Button } from "@/components/ui/button";
import { copyText, downloadText, safeFileName } from "@/lib/download";

interface EmailActionsProps {
  report: ManagerReport;
  asOf: DayNumber;
  senderName: string;
  onOpenSettings: () => void;
}

export function EmailActions({ report, asOf, senderName, onOpenSettings }: EmailActionsProps) {
  const draft = useMemo(
    () => buildEmailDraft(report, asOf, { senderName: senderName.trim() || undefined }),
    [report, asOf, senderName],
  );

  async function copyBody() {
    const ok = await copyText(draft.body);
    if (ok) {
      toast.success(`Email for ${report.name} copied`, {
        description: "Paste it into a new email. The subject is shown above the button.",
      });
    } else {
      toast.error("Could not copy the email", {
        description: "Your browser blocked it. Use \"Download draft\" instead.",
      });
    }
  }

  async function copySubject() {
    const ok = await copyText(draft.subject);
    if (ok) toast.success("Subject copied");
    else toast.error("Could not copy the subject");
  }

  function download() {
    downloadText(buildEml(draft), `${safeFileName(report.name)} - stuck candidates.eml`, "message/rfc822");
    toast.success("Draft downloaded", {
      description: "Open the .eml file to see it in your email program.",
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 print:hidden">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">To:</dt>
        <dd className="min-w-0 break-words">
          {draft.to || <span className="text-muted-foreground italic">no email address yet</span>}
        </dd>
        <dt className="text-muted-foreground">Subject:</dt>
        <dd className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="break-words">{draft.subject}</span>
          <Button variant="ghost" size="xs" onClick={copySubject}>
            <Copy aria-hidden />
            Copy subject
          </Button>
        </dd>
      </dl>
      <div className="flex flex-wrap items-center gap-2">
        <Button data-testid="copy-email" size="lg" className="h-10 px-4" onClick={copyBody}>
          <Copy aria-hidden />
          Copy email
        </Button>
        <Button data-testid="download-eml" variant="outline" size="lg" className="h-10 px-4" onClick={download}>
          <Download aria-hidden />
          Download draft (.eml)
        </Button>
      </div>
      {!report.isUnassigned && !report.email && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="underline underline-offset-3 hover:text-foreground"
            >
              Add {report.name}&apos;s email in Settings
            </button>{" "}
            to fill in the To: line.
          </span>
        </p>
      )}
    </div>
  );
}
