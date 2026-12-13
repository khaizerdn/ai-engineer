import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeFile, analyzeText, DEFAULT_RULES, dayFromISO, type AnalysisOutcome, type AnalysisResult, type Rules } from "@/core";

export const SAMPLE_AS_OF = dayFromISO("2026-11-30")!;
const ROOT = join(__dirname, "..", "..");

export function runFile(relPath: string, asOf = SAMPLE_AS_OF, rules: Rules = DEFAULT_RULES): AnalysisOutcome {
  const bytes = new Uint8Array(readFileSync(join(ROOT, relPath)));
  return analyzeFile(bytes, relPath.split("/").pop()!, { asOf, rules });
}

export function runText(text: string, asOf = SAMPLE_AS_OF, rules: Rules = DEFAULT_RULES): AnalysisOutcome {
  return analyzeText(text, "test.csv", { asOf, rules });
}

export function ok(outcome: AnalysisOutcome): AnalysisResult {
  if (!outcome.ok) throw new Error(`Expected a result, got failure: ${outcome.title}: ${outcome.message}`);
  return outcome;
}

export function allApps(r: AnalysisResult) {
  return r.managers.flatMap((m) => [...m.stuck, ...m.needsDate]);
}

export function find(r: AnalysisResult, name: string, job?: string) {
  return allApps(r).find((a) => a.name === name && (job === undefined || a.job === job));
}

export function codes(r: { issues: { code: string }[] }) {
  return r.issues.map((i) => i.code);
}
