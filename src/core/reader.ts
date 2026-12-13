import Papa from "papaparse";
import { BUILT_IN_COLUMN_ALIASES, normalizeKey, type Rules } from "./rules";
import type { ColumnMapping, FieldKey, Issue } from "./types";

export type DecodeResult =
  | { ok: true; text: string; issues: Issue[] }
  | { ok: false; title: string; message: string; issues: Issue[] };

function startsWith(bytes: Uint8Array, sig: number[]): boolean {
  return sig.every((b, i) => bytes[i] === b);
}

function notACsv(kind: string, fileName: string): DecodeResult {
  const message =
    `"${fileName}" looks like ${kind}, not a CSV file. ` +
    `In Discovered, export the applicants as CSV. If you have the file open in Excel, ` +
    `use File > Save As and pick "CSV UTF-8 (Comma delimited)", then load that file.`;
  return {
    ok: false,
    title: "This isn't a CSV file",
    message,
    issues: [{ level: "error", code: "wrong-file-type", message, action: "Nothing was read from this file." }],
  };
}

/** Turn raw file bytes into text, refusing files that are clearly not CSV. */
export function decodeBytes(bytes: Uint8Array, fileName: string): DecodeResult {
  if (bytes.length === 0) return { ok: true, text: "", issues: [] };

  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return notACsv("an Excel or Numbers file (or a zip)", fileName);
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) return notACsv("an old-style Excel (.xls) file", fileName);
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return notACsv("a PDF", fileName);
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47]) || startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return notACsv("an image", fileName);
  }

  // Excel's "Unicode Text" export is UTF-16 with a byte-order mark.
  if (startsWith(bytes, [0xff, 0xfe])) return { ok: true, text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), issues: [] };
  if (startsWith(bytes, [0xfe, 0xff])) return { ok: true, text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), issues: [] };

  const head = bytes.subarray(0, Math.min(bytes.length, 8192));
  if (head.includes(0)) return notACsv("a binary file", fileName);

  try {
    // TextDecoder strips a UTF-8 byte-order mark by default.
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), issues: [] };
  } catch {
    const text = new TextDecoder("windows-1252").decode(bytes);
    return {
      ok: true,
      text,
      issues: [
        {
          level: "info",
          code: "encoding",
          message: "The file is not saved as UTF-8 (common with older Excel versions).",
          action: "Read it as Windows Western text. If any names look garbled, re-save the file as \"CSV UTF-8\".",
        },
      ],
    };
  }
}

/** Split CSV text into rows of cells. Detects comma, semicolon, tab or pipe separators. */
export function parseCsv(text: string): string[][] {
  if (!text.trim()) return [];
  const parsed = Papa.parse<string[]>(text, { header: false, skipEmptyLines: false, delimiter: "" });
  const rows = parsed.data.map((r) => (Array.isArray(r) ? r.map((c) => (c ?? "").toString()) : []));
  // Trailing newlines produce empty final lines. Drop them so they are not counted as blank rows.
  // A row of empty cells (",,,,") is real data from a spreadsheet and is kept and counted.
  while (rows.length && rows[rows.length - 1].length <= 1 && (rows[rows.length - 1][0] ?? "").trim() === "") rows.pop();
  return rows;
}

const REQUIRED_HELP: Record<string, string> = {
  status: "Status",
  statusDate: "Status Date",
  identity: "Candidate Name or Email",
};

export type MappingResult =
  | { ok: true; mapping: ColumnMapping; issues: Issue[] }
  | { ok: false; title: string; message: string; issues: Issue[] };

/** Match the file's headers to the fields we need, whatever their order or exact spelling. */
export function mapColumns(headers: string[], rules: Rules): MappingResult {
  const issues: Issue[] = [];
  const fields: Partial<Record<FieldKey, number>> = {};
  const fieldKeys = Object.keys(BUILT_IN_COLUMN_ALIASES) as FieldKey[];

  const aliasLists = new Map<FieldKey, string[]>();
  for (const f of fieldKeys) {
    const extra = rules.columnAliases[f] ?? [];
    // Customer-specific names win over built-in ones.
    aliasLists.set(f, [...extra, ...BUILT_IN_COLUMN_ALIASES[f]].map(normalizeKey));
  }

  // For each field, pick the header whose name is the best-ranked alias.
  const used = new Set<number>();
  const candidatesByField = new Map<FieldKey, { col: number; rank: number }[]>();
  headers.forEach((h, col) => {
    const key = normalizeKey(h);
    if (!key) return;
    for (const f of fieldKeys) {
      const rank = aliasLists.get(f)!.indexOf(key);
      if (rank >= 0) {
        const list = candidatesByField.get(f) ?? [];
        list.push({ col, rank });
        candidatesByField.set(f, list);
      }
    }
  });

  for (const f of fieldKeys) {
    const list = (candidatesByField.get(f) ?? []).filter((c) => !used.has(c.col));
    if (!list.length) continue;
    list.sort((a, b) => a.rank - b.rank || a.col - b.col);
    fields[f] = list[0].col;
    used.add(list[0].col);
    const extras = list.slice(1);
    if (extras.length) {
      issues.push({
        level: "warning",
        code: "duplicate-column",
        message: `More than one column could be "${headers[list[0].col]}": ${extras.map((e) => `"${headers[e.col]}"`).join(", ")}.`,
        action: `Used the "${headers[list[0].col]}" column and ignored the others.`,
      });
      extras.forEach((e) => used.add(e.col));
    }
  }

  const unknown = headers.filter((h, i) => !used.has(i) && h.trim() !== "");
  if (unknown.length) {
    issues.push({
      level: "info",
      code: "unknown-column",
      message: `The file has ${unknown.length === 1 ? "a column" : "columns"} this tool doesn't use: ${unknown.map((u) => `"${u}"`).join(", ")}.`,
      action: "Ignored them. Nothing else changes.",
    });
  }

  const missing: string[] = [];
  if (fields.status === undefined) missing.push(REQUIRED_HELP.status);
  if (fields.statusDate === undefined) missing.push(REQUIRED_HELP.statusDate);
  if (fields.name === undefined && fields.email === undefined) missing.push(REQUIRED_HELP.identity);

  const mapping: ColumnMapping = { headers, fields, unknown };

  if (missing.length) {
    const found = headers.filter((h) => h.trim()).map((h) => `"${h}"`).join(", ") || "(none)";
    const message =
      `This file is missing ${missing.length === 1 ? "a column" : "columns"} the tool needs: ${missing.join(", ")}. ` +
      `Columns found: ${found}. Make sure you exported the applicant list from Discovered, ` +
      `with the header row left in.`;
    return {
      ok: false,
      title: "Some columns are missing",
      message,
      issues: [...issues, { level: "error", code: "missing-column", message, action: "Nothing was checked." }],
    };
  }

  if (fields.manager === undefined) {
    issues.push({
      level: "warning",
      code: "missing-column",
      message: "The file has no Hiring Manager column.",
      action: "Everyone is in the Unassigned list.",
    });
  }
  if (fields.job === undefined) {
    issues.push({
      level: "warning",
      code: "missing-column",
      message: "The file has no Job Title column.",
      action: "Candidates who applied for several jobs can't be told apart, so their rows are treated as one application.",
    });
  }

  return { ok: true, mapping, issues };
}
