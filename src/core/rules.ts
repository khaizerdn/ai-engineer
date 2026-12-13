import { z } from "zod";
import defaultRulesJson from "../rules/default.json";
import type { FieldKey } from "./types";

const StatusRuleSchema = z.object({
  /** Status name as it appears in Discovered. */
  name: z.string().min(1),
  /** Other spellings that mean the same status. */
  aliases: z.array(z.string()).default([]),
  /** Closed statuses are never stuck. */
  closed: z.boolean().default(false),
  /** Stuck once the candidate has waited MORE than this many days. */
  stuckAfterDays: z.number().int().min(0).max(365).optional(),
  reason: z.string().default(""),
  nextAction: z.string().default(""),
});

const FieldKeySchema = z.enum(["name", "email", "job", "manager", "status", "statusDate", "score"]);

export const RulesSchema = z
  .object({
    version: z.literal(1),
    customerName: z.string().default(""),
    /** How to read dates like 03/04/2026 when the file itself gives no clue. */
    dateOrder: z.enum(["MDY", "DMY"]).default("MDY"),
    statuses: z.array(StatusRuleSchema).min(1),
    unknownStatus: z.object({
      stuckAfterDays: z.number().int().min(0).max(365),
      reason: z.string(),
      nextAction: z.string(),
    }),
    /** Extra header names for a customer whose export uses different column names. */
    columnAliases: z.partialRecord(FieldKeySchema, z.array(z.string())).default({}),
    /** Hiring manager name -> email address. */
    managerEmails: z.record(z.string(), z.string()).default({}),
  })
  .superRefine((rules, ctx) => {
    rules.statuses.forEach((s, i) => {
      if (!s.closed && s.stuckAfterDays === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["statuses", i, "stuckAfterDays"],
          message: `Status "${s.name}" needs either "closed": true or a "stuckAfterDays" number.`,
        });
      }
    });
  });

export type Rules = z.infer<typeof RulesSchema>;
export type StatusRule = Rules["statuses"][number];

export type RulesParseResult = { ok: true; rules: Rules } | { ok: false; message: string };

/** Validate a rules object (for example a customer's rules file) and explain any problem in plain English. */
export function parseRules(input: unknown): RulesParseResult {
  const parsed = RulesSchema.safeParse(input);
  if (parsed.success) return { ok: true, rules: parsed.data };
  const message = parsed.error.issues
    .map((i) => `${i.path.length ? i.path.join(" > ") + ": " : ""}${i.message}`)
    .join("\n");
  return { ok: false, message };
}

const parsedDefault = parseRules(defaultRulesJson);
if (!parsedDefault.ok) {
  throw new Error(`The built-in rules file is invalid:\n${parsedDefault.message}`);
}

/** This customer's rules. Treat as read-only; clone before changing. */
export const DEFAULT_RULES: Rules = parsedDefault.rules;

/** Lowercase, trim, and collapse anything that is not a letter or digit into one space. */
export function normalizeKey(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Find the rule for a status, matching names and aliases while ignoring case and punctuation. */
export function findStatusRule(rules: Rules, status: string): StatusRule | undefined {
  const key = normalizeKey(status);
  if (!key) return undefined;
  return rules.statuses.find(
    (s) => normalizeKey(s.name) === key || s.aliases.some((a) => normalizeKey(a) === key),
  );
}

/** Built-in header names for each field. Customers can add more through rules.columnAliases. */
export const BUILT_IN_COLUMN_ALIASES: Record<FieldKey, string[]> = {
  name: ["Candidate Name", "Name", "Full Name", "Candidate", "Applicant", "Applicant Name"],
  email: ["Email", "Email Address", "E-mail", "Candidate Email", "Applicant Email"],
  job: ["Job Title", "Job", "Position", "Role", "Job Name", "Opening"],
  manager: ["Hiring Manager", "Manager", "Hiring Manager Name", "Owner", "Job Owner"],
  status: ["Status", "Stage", "Current Status", "Candidate Status", "Pipeline Stage"],
  statusDate: [
    "Status Date",
    "Status Changed",
    "Status Updated",
    "Status Change Date",
    "Last Status Change",
    "Last Updated",
    "Stage Date",
    "Date",
  ],
  score: ["Assessment Score", "Score", "Assessment Result"],
};
