import { formatDay } from "./dates";
import type { ClassifiedApplication, DayNumber, EmailDraft, ManagerReport } from "./types";

function line(a: ClassifiedApplication): string {
  return a.job ? `${a.name} - ${a.job}` : a.name;
}

function alsoApplied(a: ClassifiedApplication): string | null {
  if (!a.otherApplications.length) return null;
  const parts = a.otherApplications.map(
    (o) => `${o.job || "another job"}${o.manager ? ` (${o.manager})` : ""}: ${o.status || "no status"}`,
  );
  return `Also applied: ${parts.join("; ")}`;
}

/** A plain-text email for one hiring manager, ready to paste into any mail program. */
export function buildEmailDraft(report: ManagerReport, asOf: DayNumber, opts: { senderName?: string } = {}): EmailDraft {
  const week = formatDay(asOf);
  const subject = report.isUnassigned
    ? `Candidates with no hiring manager - ${week}`
    : `Stuck candidates for ${report.name} - ${week}`;

  const firstName = report.isUnassigned ? "" : report.name.split(" ")[0];
  const out: string[] = [];
  out.push(firstName ? `Hi ${firstName},` : "Hi,");
  out.push("");

  const total = report.stuck.length + report.needsDate.length;
  if (total === 0) {
    out.push("Good news: nobody on your list is stuck this week.");
  } else {
    if (report.isUnassigned) {
      out.push("These candidates have no hiring manager in Discovered, so nobody is following them up. Could you pick them up or forward them to the right person?");
    } else {
      out.push(
        `${report.stuck.length === 1 && report.needsDate.length === 0 ? "This candidate is" : "These candidates are"} waiting on us. Could you take the next step this week?`,
      );
    }

    report.stuck.forEach((a, i) => {
      if (a.verdict.kind !== "stuck") return;
      out.push("");
      out.push(`${i + 1}. ${line(a)}`);
      out.push(`   ${a.status}, waiting ${a.verdict.days} ${a.verdict.days === 1 ? "day" : "days"}: ${a.verdict.reason}.`);
      out.push(`   Next: ${a.verdict.nextAction}.`);
      const also = alsoApplied(a);
      if (also) out.push(`   ${also}.`);
    });

    if (report.needsDate.length) {
      out.push("");
      out.push("No status date in the export, so I couldn't tell how long these have waited. Please check them in Discovered:");
      for (const a of report.needsDate) {
        out.push(`- ${line(a)} (${a.status})`);
      }
    }
  }

  out.push("");
  out.push("Thanks,");
  if (opts.senderName?.trim()) out.push(opts.senderName.trim());

  return { to: report.email, subject, body: out.join("\n") };
}

/** Strip anything that could break out of an email header line. */
function headerSafe(value: string): string {
  return value.replace(/[\r\n\u0000-\u001f\u007f]+/g, " ").trim();
}

/** UTF-8 text as base64. Works in the browser and in Node. */
function utf8Base64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

/** URL-safe base64 with no padding, as the Gmail API expects for raw messages. */
export function base64Url(value: string): string {
  return utf8Base64(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function encodeHeader(value: string): string {
  const safe = headerSafe(value);
  // Plain ASCII can go as-is; anything else uses RFC 2047 base64 encoding.
  if (/^[\x20-\x7e]*$/.test(safe)) return safe;
  return `=?UTF-8?B?${utf8Base64(safe)}?=`;
}

const SIMPLE_EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

/** The address, if it is one address we can safely put in a To: field. Otherwise "". */
function validTo(value: string): string {
  const to = headerSafe(value);
  return to && SIMPLE_EMAIL.test(to) ? to : "";
}

/** A plain-text RFC 822 message. `unsent` marks it as a draft for desktop mail programs. */
export function buildMimeMessage(draft: EmailDraft, opts: { unsent: boolean }): string {
  const headers: string[] = [];
  const to = validTo(draft.to);
  if (to) headers.push(`To: ${to}`);
  headers.push(`Subject: ${encodeHeader(draft.subject)}`);
  if (opts.unsent) headers.push("X-Unsent: 1");
  headers.push("MIME-Version: 1.0");
  headers.push("Content-Type: text/plain; charset=UTF-8");
  headers.push("Content-Transfer-Encoding: 8bit");
  const body = draft.body.replace(/\r?\n/g, "\r\n");
  return `${headers.join("\r\n")}\r\n\r\n${body}\r\n`;
}

/** The contents of a .eml file. Mail programs (Outlook, Apple Mail, Thunderbird) open it as an unsent draft. */
export function buildEml(draft: EmailDraft): string {
  return buildMimeMessage(draft, { unsent: true });
}

/** Gmail stops opening compose links somewhere past this length, so stay well under it. */
export const GMAIL_URL_LIMIT = 6000;

/**
 * A link that opens Gmail's compose window with the email filled in. Gmail keeps it in Drafts.
 * If the email is too long for a link, the body is left out and `bodyIncluded` is false.
 */
export function buildGmailComposeUrl(draft: EmailDraft): { url: string; bodyIncluded: boolean } {
  const base = "https://mail.google.com/mail/?view=cm&fs=1";
  const to = validTo(draft.to);
  const head = `${base}${to ? `&to=${encodeURIComponent(to)}` : ""}&su=${encodeURIComponent(headerSafe(draft.subject))}`;
  const full = `${head}&body=${encodeURIComponent(draft.body)}`;
  return full.length <= GMAIL_URL_LIMIT ? { url: full, bodyIncluded: true } : { url: head, bodyIncluded: false };
}
