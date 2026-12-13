/**
 * Public API of the stuck-candidates engine. The UI imports only from here.
 *
 *   analyzeFile(bytes, fileName, { asOf, rules }) -> AnalysisOutcome   (sniffs file type and encoding first)
 *   analyzeText(text, fileName, { asOf, rules })  -> AnalysisOutcome
 *   buildEmailDraft(report, rows?) -> EmailDraft { body, html }        (email for one manager, a table per type)
 *   buildGmailComposeUrl(draft)                   -> { url, bodyIncluded } (Gmail compose link)
 *   buildMimeMessage(draft, attachments) / base64Url -> raw message for the Gmail API
 *   candidateSheet(rows, name) + buildXlsx(sheet)  -> .xlsx bytes of the candidate table
 *   buildHtmlReport({ title, asOf, managers })      -> one .html page with the filters and table, like the app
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
  daysText,
  GMAIL_COMPOSE_URL,
  GMAIL_URL_LIMIT,
  type EmailAttachment,
} from "./email";
export { buildXlsx, safeSheetName, XLSX_MIME, type XlsxCell, type XlsxSheet } from "./xlsx";
export { buildHtmlReport, HTML_MIME, type ReportFilter } from "./html-report";
export {
  alsoAppliedText,
  candidateSheet,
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
