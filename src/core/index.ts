/**
 * Public API of the stuck-candidates engine. The UI imports only from here.
 *
 *   analyzeFile(bytes, fileName, { asOf, rules }) -> AnalysisOutcome   (sniffs file type and encoding first)
 *   analyzeText(text, fileName, { asOf, rules })  -> AnalysisOutcome
 *   buildEmailDraft(report, rows?) -> EmailDraft { body, html }        (email for one manager: a summary, no list)
 *   buildGmailComposeUrl(draft)                   -> { url, bodyIncluded } (Gmail compose link)
 *   buildMimeMessage(draft, attachments) / base64Url -> raw message for the Gmail API
 *   fileSummary(result)                          -> the "About this file" line: what happened to every row
 *   candidateSheet(rows, name) + buildXlsx(sheet)  -> .xlsx bytes of the candidate table
 */
export * from "./types";
export { analyzeFile, analyzeText, type AnalyzeOptions } from "./pipeline";
export {
  base64Url,
  buildEmailDraft,
  buildGmailCompose,
  buildGmailComposeUrl,
  buildMimeMessage,
  emailSubject,
  summarize,
  type EmailSummary,
  daysText,
  GMAIL_COMPOSE_URL,
  GMAIL_URL_LIMIT,
  type EmailAttachment,
} from "./email";
export { fileSummary, type FileSummary } from "./summary";
export { buildXlsx, safeSheetName, XLSX_MIME, type XlsxCell, type XlsxSheet } from "./xlsx";
export {
  alsoAppliedText,
  candidateSheet,
  matchesSearch,
  nextActionText,
  notesText,
  TYPE_LABELS,
  whyText,
  htmlFileName,
  xlsxFileName,
} from "./table";
export {
  DEFAULT_RULES,
  parseRules,
  normalizeKey,
  findStatusRule,
  type Rules,
  type StatusRule,
} from "./rules";
export { formatDay, todayDay, dayToISO, dayFromISO } from "./dates";
