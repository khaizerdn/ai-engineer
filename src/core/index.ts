/**
 * Public API of the stuck-candidates engine. The UI imports only from here.
 *
 *   analyzeFile(bytes, fileName, { asOf, rules }) -> AnalysisOutcome   (sniffs file type and encoding first)
 *   analyzeText(text, fileName, { asOf, rules })  -> AnalysisOutcome
 *   buildEmailDraft(report, asOf, { senderName }) -> EmailDraft         (plain-text email for one manager)
 *   buildEml(draft)                               -> string             (.eml file contents, opens as a draft)
 *   buildGmailComposeUrl(draft)                   -> { url, bodyIncluded } (Gmail compose link)
 *   buildMimeMessage(draft, { unsent }) / base64Url -> raw message for the Gmail API
 */
export * from "./types";
export { analyzeFile, analyzeText, type AnalyzeOptions } from "./pipeline";
export { base64Url, buildEmailDraft, buildEml, buildGmailComposeUrl, buildMimeMessage, GMAIL_URL_LIMIT } from "./email";
export {
  DEFAULT_RULES,
  parseRules,
  normalizeKey,
  findStatusRule,
  type Rules,
  type StatusRule,
} from "./rules";
export { formatDay, todayDay, dayToISO, dayFromISO } from "./dates";
