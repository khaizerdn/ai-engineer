import { formatDay } from "./dates";
import { nextActionText, statusDateText, TYPE_LABELS, whyText } from "./table";
import type { ClassifiedApplication, DayNumber, EmailDraft, ManagerReport, Verdict } from "./types";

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

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "20 days", "No date" or "—": the Days waiting column. */
export function daysText(a: ClassifiedApplication): string {
  const v = a.verdict;
  if (v.kind === "stuck" || v.kind === "waiting") return plural(v.days, "day");
  if (v.kind === "needsDate") return "No date";
  return "—";
}

const KIND_ORDER: Verdict["kind"][] = ["stuck", "needsDate", "waiting", "closed"];

/** The rows split into one group per type, in the order the email shows them. Empty groups are left out. */
function groupByKind(rows: ClassifiedApplication[]) {
  return KIND_ORDER.map((kind) => ({ kind, rows: rows.filter((a) => a.verdict.kind === kind) })).filter((g) => g.rows.length);
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const HTML_COLUMNS: { label: string; value: (a: ClassifiedApplication) => string }[] = [
  { label: "Candidate", value: (a) => a.name },
  { label: "Email", value: (a) => a.email },
  { label: "Job title", value: (a) => a.job },
  { label: "Status", value: (a) => a.status },
  { label: "Status date", value: statusDateText },
  { label: "Days waiting", value: daysText },
  { label: "Next action", value: nextActionText },
  { label: "Why", value: whyText },
];

const CELL = "border:1px solid #e4e4e7;padding:6px 10px;text-align:left;vertical-align:top;";

function htmlTable(rows: ClassifiedApplication[]): string {
  const head = HTML_COLUMNS.map((c) => `<th style="${CELL}background:#f4f4f5;font-weight:600;white-space:nowrap;">${c.label}</th>`).join("");
  const body = rows
    .map((a) => `<tr>${HTML_COLUMNS.map((c) => `<td style="${CELL}">${escapeHtml(c.value(a)) || "—"}</td>`).join("")}</tr>`)
    .join("");
  return `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px;margin:0 0 16px;"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

/** A short subject: "Stuck candidates – Mon 30 Nov 2026", or "Candidates with no hiring manager – …". */
export function emailSubject(report: ManagerReport, asOf: DayNumber): string {
  return `${report.isUnassigned ? "Candidates with no hiring manager" : "Stuck candidates"} – ${formatDay(asOf)}`;
}

/** One candidate in the plain-text email. */
function textLines(a: ClassifiedApplication, n: number): string[] {
  const v = a.verdict;
  const since = a.statusDate !== null ? ` since ${statusDateText(a)}` : "";
  if (v.kind === "stuck") {
    const out = [`${n}. ${line(a)}`, `   ${a.status}${since}: ${plural(v.days, "day")}`, `   Why: ${v.reason}`, `   Next: ${v.nextAction}`];
    const also = alsoApplied(a);
    if (also) out.push(`   ${also}`);
    return out;
  }
  if (v.kind === "needsDate") return [`${n}. ${line(a)}`, `   ${a.status}, no status date`, `   Next: ${v.nextAction}`];
  if (v.kind === "waiting") return [`${n}. ${line(a)}: ${a.status}${since}, ${plural(v.days, "day")}`];
  return [`${n}. ${line(a)}: ${a.status}`];
}

/**
 * The email for one hiring manager: a greeting, then one section per type (Stuck, No status date,
 * Within limit, Closed) for the rows given. `body` is plain text, which is all a Gmail link can
 * carry; `html` is the same email with a table per section, for drafts saved through the Gmail API.
 * Without `rows`, the email lists the manager's stuck and no-status-date candidates.
 * With `maxRows`, only the first rows are listed and a line says how many more there are.
 */
export function buildEmailDraft(
  report: ManagerReport,
  rows?: ClassifiedApplication[],
  opts: { asOf?: DayNumber; maxRows?: number } = {},
): EmailDraft {
  const all = rows ?? [...report.stuck, ...report.needsDate];
  const list = opts.maxRows !== undefined ? all.slice(0, opts.maxRows) : all;
  const left = all.length - list.length;
  const groups = groupByKind(list);
  const stuckCount = all.filter((a) => a.verdict.kind === "stuck").length;
  const actionCount = stuckCount + all.filter((a) => a.verdict.kind === "needsDate").length;

  const firstName = report.isUnassigned ? "" : report.name.split(" ")[0];
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  const intro =
    actionCount === 0
      ? "Good news: nobody on your list is stuck this week."
      : report.isUnassigned
        ? "These candidates have no hiring manager in Discovered, so nobody is following them up. Could you pick them up or forward them to the right person?"
        : `${stuckCount === 1 && actionCount === 1 ? "This candidate is" : "These candidates are"} waiting on us. Could you take the next step this week?`;

  const text: string[] = [greeting, "", intro];
  const html: string[] = [`<p>${escapeHtml(greeting)}</p>`, `<p>${escapeHtml(intro)}</p>`];

  for (const g of groups) {
    const total = all.filter((a) => a.verdict.kind === g.kind).length;
    const title = `${TYPE_LABELS[g.kind]} (${total})`;
    html.push(`<p style="margin:16px 0 6px;"><b>${escapeHtml(title)}</b></p>`, htmlTable(g.rows));
    // A blank line under the title and between candidates, so each one is easy to pick out.
    text.push("", title.toUpperCase());
    g.rows.forEach((a, i) => text.push("", ...textLines(a, i + 1)));
  }
  if (left > 0) {
    const more = `...and ${left.toLocaleString("en-US")} more ${left === 1 ? "candidate" : "candidates"}: see the attached page (open it in your browser).`;
    text.push("", more);
    html.push(`<p>${escapeHtml(more)}</p>`);
  }

  text.push("", "Thanks,");
  html.push("<p>Thanks,</p>");
  return {
    ...(opts.asOf !== undefined ? { subject: emailSubject(report, opts.asOf) } : {}),
    body: text.join("\n"),
    html: `<div style="font-family:Arial,sans-serif;font-size:14px;">${html.join("")}</div>`,
  };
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

/**
 * The Gmail link for one manager's email, listing as many of the rows as fit in a link
 * (most urgent first, as the rows are ordered) and saying how many more there are.
 */
export function buildGmailCompose(
  report: ManagerReport,
  rows: ClassifiedApplication[],
  asOf: DayNumber,
): { url: string; listed: number; total: number } {
  const fits = (n: number) => buildGmailComposeUrl(buildEmailDraft(report, rows, { asOf, maxRows: n })).bodyIncluded;
  if (fits(rows.length)) {
    return { url: buildGmailComposeUrl(buildEmailDraft(report, rows, { asOf })).url, listed: rows.length, total: rows.length };
  }
  // Binary search for the most rows that still fit.
  let lo = 0;
  let hi = rows.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid - 1;
  }
  return { url: buildGmailComposeUrl(buildEmailDraft(report, rows, { asOf, maxRows: lo })).url, listed: lo, total: rows.length };
}
