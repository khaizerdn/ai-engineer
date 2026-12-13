import { formatDay } from "./dates";
import { TYPE_LABELS } from "./table";
import type { ClassifiedApplication, DayNumber, EmailDraft, ManagerReport, Verdict } from "./types";

function plural(n: number, word: string): string {
  return `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
}

/** "20 days", "No date" or "—": the Days waiting column. */
export function daysText(a: ClassifiedApplication): string {
  const v = a.verdict;
  if (v.kind === "stuck" || v.kind === "waiting") return plural(v.days, "day");
  if (v.kind === "needsDate") return "No date";
  return "—";
}

const KIND_ORDER: Verdict["kind"][] = ["stuck", "needsDate", "waiting", "closed"];

/** What each count means, after the number: "12 stuck: waiting on us past their time limit". */
const KIND_NOTES: Record<Verdict["kind"], string> = {
  stuck: "waiting on us past their time limit",
  needsDate: "no status date in Discovered, so please check them",
  waiting: "still within their time limit",
  closed: "rejected, hired or withdrawn",
};

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** A short subject: "Stuck candidates – Mon 30 Nov 2026", or "Candidates with no hiring manager – …". */
export function emailSubject(report: ManagerReport, asOf: DayNumber): string {
  return `${report.isUnassigned ? "Candidates with no hiring manager" : "Stuck candidates"} – ${formatDay(asOf)}`;
}

/** The numbers the email gives instead of a list. */
export interface EmailSummary {
  /** How many of each type, in the order the email shows them; types with nobody are left out. */
  counts: { kind: Verdict["kind"]; count: number }[];
  /** The longest wait among the stuck candidates, in days. */
  longestWait: number | null;
  /** Stuck candidates per status, most first. */
  stuckByStatus: { status: string; count: number }[];
  total: number;
}

export function summarize(rows: ClassifiedApplication[]): EmailSummary {
  const counts = KIND_ORDER.map((kind) => ({ kind, count: rows.filter((a) => a.verdict.kind === kind).length })).filter(
    (c) => c.count > 0,
  );
  let longestWait: number | null = null;
  const byStatus = new Map<string, number>();
  for (const a of rows) {
    if (a.verdict.kind !== "stuck") continue;
    longestWait = Math.max(longestWait ?? 0, a.verdict.days);
    byStatus.set(a.status, (byStatus.get(a.status) ?? 0) + 1);
  }
  const stuckByStatus = [...byStatus]
    .map(([status, count]) => ({ status, count }))
    .sort((x, y) => y.count - x.count || x.status.localeCompare(y.status));
  return { counts, longestWait, stuckByStatus, total: rows.length };
}

/**
 * The email for one hiring manager: a greeting, a short summary of the candidates in view (how
 * many of each type, the longest wait, and what the stuck ones are waiting on), and a pointer to
 * the attached page for the list itself. No candidate is named: the email stays short, and the
 * names travel in the attachment. `body` is plain text, which is all a Gmail link can carry;
 * `html` is the same email formatted, for drafts saved through the Gmail API.
 * Without `rows`, the summary covers the manager's stuck and no-status-date candidates.
 */
export function buildEmailDraft(
  report: ManagerReport,
  rows?: ClassifiedApplication[],
  opts: { asOf?: DayNumber } = {},
): EmailDraft {
  const all = rows ?? [...report.stuck, ...report.needsDate];
  const sum = summarize(all);
  const stuckCount = sum.counts.find((c) => c.kind === "stuck")?.count ?? 0;
  const actionCount = stuckCount + (sum.counts.find((c) => c.kind === "needsDate")?.count ?? 0);

  const firstName = report.isUnassigned ? "" : report.name.split(" ")[0];
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  const intro =
    actionCount === 0
      ? "Good news: nobody on your list is stuck this week."
      : report.isUnassigned
        ? "These candidates have no hiring manager in Discovered, so nobody is following them up. Could you pick them up or forward them to the right person?"
        : `${actionCount === 1 ? "One candidate is" : "Some candidates are"} waiting on us. Could you take the next step this week?`;
  const heading = opts.asOf !== undefined ? `Summary, counted up to ${formatDay(opts.asOf)}:` : "Summary:";

  const countLines = sum.counts.map((c) => {
    const wait = c.kind === "stuck" && sum.longestWait !== null ? ` (longest wait ${plural(sum.longestWait, "day")})` : "";
    return `${TYPE_LABELS[c.kind]}: ${c.count.toLocaleString("en-US")}${wait}, ${KIND_NOTES[c.kind]}`;
  });
  const statusLines = sum.stuckByStatus.map((s) => `${s.status}: ${s.count.toLocaleString("en-US")}`);
  const pointer =
    sum.total > 0
      ? `The full list, with each candidate's next step, is in the attached page (${plural(sum.total, "candidate")}). Open it in your browser.`
      : "";

  const text: string[] = [greeting, "", intro];
  const html: string[] = [`<p>${escapeHtml(greeting)}</p>`, `<p>${escapeHtml(intro)}</p>`];
  if (countLines.length) {
    text.push("", heading, ...countLines.map((l) => `- ${l}`));
    html.push(`<p style="margin:16px 0 6px;"><b>${escapeHtml(heading)}</b></p>`, list(countLines));
  }
  if (statusLines.length) {
    text.push("", "The stuck candidates are waiting at:", ...statusLines.map((l) => `- ${l}`));
    html.push(`<p style="margin:16px 0 6px;"><b>The stuck candidates are waiting at:</b></p>`, list(statusLines));
  }
  if (pointer) {
    text.push("", pointer);
    html.push(`<p>${escapeHtml(pointer)}</p>`);
  }

  text.push("", "Thanks,");
  html.push("<p>Thanks,</p>");
  return {
    ...(opts.asOf !== undefined ? { subject: emailSubject(report, opts.asOf) } : {}),
    body: text.join("\n"),
    html: `<div style="font-family:Arial,sans-serif;font-size:14px;">${html.join("")}</div>`,
  };
}

function list(lines: string[]): string {
  return `<ul style="margin:0 0 12px;padding-left:20px;">${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>`;
}

/** Gmail's compose window with nothing filled in. */
export const GMAIL_COMPOSE_URL = "https://mail.google.com/mail/?view=cm&fs=1";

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

/** A file to attach to an email. */
export interface EmailAttachment {
  fileName: string;
  mimeType: string;
  data: Uint8Array;
}

/** Bytes as base64, wrapped at 76 characters as email requires. */
function bytesBase64Lines(data: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < data.length; i += 0x8000) {
    binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  return (btoa(binary).match(/.{1,76}/g) ?? []).join("\r\n");
}

/** A file name safe inside a quoted header value. */
function headerFileName(name: string): string {
  return name.replace(/[^\x20-\x7e]+/g, "_").replace(/["\\]/g, "_").trim() || "attachment";
}

/**
 * An RFC 822 message for the Gmail API: the text, plus any attached files. The recipient and
 * subject are left for the office manager to type in Gmail.
 */
export function buildMimeMessage(draft: EmailDraft, attachments: EmailAttachment[] = []): string {
  const text = draft.body.replace(/\r?\n/g, "\r\n");
  const html = draft.html?.replace(/\r?\n/g, "\r\n");
  // Base64 never contains "_", so only the email itself could clash with a separator; avoid that.
  const content = `${text}\n${html ?? ""}`;
  const pick = (name: string) => {
    let b = name;
    for (let n = 1; content.includes(b); n++) b = `${name}_${n}`;
    return b;
  };

  // The email itself: plain text, or plain text plus the formatted version.
  const textPart = ["Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: 8bit", "", text];
  let bodyPart = textPart;
  if (html) {
    const alt = pick("=_stuck_candidates_alt");
    bodyPart = [
      `Content-Type: multipart/alternative; boundary="${alt}"`,
      "",
      `--${alt}`,
      ...textPart,
      `--${alt}`,
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      html,
      `--${alt}--`,
    ];
  }

  // The subject as an encoded word, so any character is safe in the header.
  const head = ["MIME-Version: 1.0", ...(draft.subject ? [`Subject: =?UTF-8?B?${utf8Base64(draft.subject)}?=`] : [])];
  if (!attachments.length) return [...head, ...bodyPart, ""].join("\r\n");

  const boundary = pick("=_stuck_candidates_part");
  const lines = [...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", `--${boundary}`, ...bodyPart];
  for (const file of attachments) {
    const name = headerFileName(file.fileName);
    lines.push(
      `--${boundary}`,
      `Content-Type: ${file.mimeType}; name="${name}"`,
      `Content-Disposition: attachment; filename="${name}"`,
      "Content-Transfer-Encoding: base64",
      "",
      bytesBase64Lines(file.data),
    );
  }
  lines.push(`--${boundary}--`, "");
  return lines.join("\r\n");
}

/**
 * The longest compose link to send. Gmail's servers answer "400 Bad Request" to links longer than
 * about 8,190 characters (measured 13 Dec 2026), so stay a little under that.
 */
export const GMAIL_URL_LIMIT = 8000;

/**
 * A link that opens Gmail's compose window with the subject and email text filled in. The
 * recipient is typed in Gmail. If the text is too long for a link, it is left out and
 * `bodyIncluded` is false.
 */
export function buildGmailComposeUrl(draft: EmailDraft): { url: string; bodyIncluded: boolean } {
  const base = draft.subject ? `${GMAIL_COMPOSE_URL}&su=${encodeURIComponent(draft.subject)}` : GMAIL_COMPOSE_URL;
  const full = `${base}&body=${encodeURIComponent(draft.body)}`;
  return full.length <= GMAIL_URL_LIMIT ? { url: full, bodyIncluded: true } : { url: base, bodyIncluded: false };
}

/** The Gmail link for one manager's email: the subject and the summary filled in. */
export function buildGmailCompose(report: ManagerReport, rows: ClassifiedApplication[], asOf: DayNumber): { url: string } {
  return { url: buildGmailComposeUrl(buildEmailDraft(report, rows, { asOf })).url };
}
