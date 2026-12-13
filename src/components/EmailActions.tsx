"use client";

import { useMemo } from "react";
import { Copy, Download, Info, Mail } from "lucide-react";
import { toast } from "sonner";
import { buildEmailDraft, buildEml, buildGmailComposeUrl, type DayNumber, type ManagerReport } from "@/core";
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

  async function openGmail() {
    const { url, bodyIncluded } = buildGmailComposeUrl(draft);
    if (bodyIncluded) {
      window.open(url, "_blank", "noopener");
      toast.success(`Opened in Gmail for ${report.name}`, {
        description: "Check it and click Send. Gmail keeps it in your Drafts until then.",
      });
      return;
    }
    // Too long for a link: fill in To and Subject, and put the text on the clipboard to paste.
    const ok = await copyText(draft.body);
    window.open(url, "_blank", "noopener");
    if (ok) {
      toast.success("Email text copied", {
        description: "This email is too long to fill in automatically. Paste it into the Gmail window.",
      });
    } else {
      toast.error("Could not copy the email text", {
        description: "Gmail opened with the address and subject. Use \"Copy email\" and paste the text in.",
      });
    }
  }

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
        <Button data-testid="open-gmail" size="lg" className="h-10 px-4" onClick={openGmail}>
          <Mail aria-hidden />
          Open in Gmail
        </Button>
        <Button data-testid="copy-email" variant="outline" size="lg" className="h-10 px-4" onClick={copyBody}>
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
