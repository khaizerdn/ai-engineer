import { describe, expect, it } from "vitest";
import { analyzeFile, DEFAULT_RULES, dayFromISO } from "@/core";
import { notesText } from "@/core/table";
import { allApps, codes, find, ok, runFile, runText, SAMPLE_AS_OF } from "./helpers";

describe("columns in a different order, plus columns the tool has never seen", () => {
  const r = ok(runFile("samples/messy/shuffled_and_extra_columns.csv"));

  it("finds the right columns by name", () => {
    expect(find(r, "Omar Patel")!.verdict).toMatchObject({ kind: "stuck", days: 11 });
    expect(find(r, "Lopez, Kai")!.job).toBe("Plumber");
  });
  it("reports the extra columns and ignores them", () => {
    expect(r.columns.unknown).toEqual(["Source", "Notes"]);
    expect(codes(r)).toContain("unknown-column");
  });
  it("handles quotes and commas inside cells", () => {
    expect(r.reconciliation).toMatchObject({ rowsRead: 4, applications: 4, closed: 1, balanced: true });
  });
  it("understands other header spellings", () => {
    const text = "Applicant,E-mail,Position,Manager,Stage,Last Updated\nZed Ray,zed@example.com,Plumber,Mike Torres,Offer Sent,2026-11-01\n";
    expect(find(ok(runText(text)), "Zed Ray")!.verdict).toMatchObject({ kind: "stuck", days: 29 });
  });
  it("accepts a customer's own column names from the rules", () => {
    const rules = { ...DEFAULT_RULES, columnAliases: { statusDate: ["Moved On"] } };
    const text = "Name,Status,Moved On\nZed Ray,Offer Sent,2026-11-01\n";
    expect(ok(runText(text, undefined, rules)).reconciliation.stuck).toBe(1);
  });
});

describe("missing or blank fields", () => {
  const r = ok(runFile("samples/messy/blank_fields.csv"));

  it("still accounts for every row", () => {
    expect(r.reconciliation).toMatchObject({ rowsRead: 9, blankRowsSkipped: 2, unusableRows: 1, applications: 6, balanced: true });
  });
  it("sets aside a row with no name and no email, and says which row", () => {
    expect(r.issues.find((i) => i.code === "unusable-row")!.rows).toEqual([4]);
  });
  it("puts a candidate with no hiring manager in Unassigned", () => {
    expect(r.managers.find((m) => m.isUnassigned)!.stuck.map((a) => a.name)).toEqual(["Ana Smith"]);
  });
  it("lists a candidate with no date under 'needs a date'", () => {
    expect(find(r, "Quinn Santos")!.verdict.kind).toBe("needsDate");
  });
  it("uses the general rule for a blank status and reports it", () => {
    expect(find(r, "Tom Reed")!).toMatchObject({ unknownStatus: true, verdict: { kind: "stuck", days: 18 } });
    expect(codes(r)).toContain("missing-status");
  });
  it("uses the general rule for a status it doesn't know, and reports it", () => {
    expect(find(r, "Cara Diaz")!).toMatchObject({ unknownStatus: true, status: "Phone Screen", verdict: { kind: "stuck", days: 15 } });
    expect(r.issues.find((i) => i.code === "unknown-status")!.message).toContain("Phone Screen");
  });
  it("treats '  dana wu ' and 'Dana Wu' as the same manager", () => {
    const text = "Name,Hiring Manager,Status,Status Date\nA One,Dana Wu,Offer Sent,2026-11-01\nB Two,  dana wu ,Offer Sent,2026-11-01\nC Three,Dana Wu,Offer Sent,2026-11-01\n";
    const res = ok(runText(text));
    expect(res.managers.map((m) => [m.name, m.stuck.length])).toEqual([["Dana Wu", 3]]);
    expect(codes(res)).toContain("manager-name-variants");
  });
  it("reads a row with a missing last cell", () => {
    expect(codes(r)).toContain("ragged-row");
    expect(find(r, "Ben Ito")).toBeUndefined(); // Interview Scheduled 5 days ago: within the limit
  });
});

describe("dates in more than one format", () => {
  const r = ok(runFile("samples/messy/day_first_and_odd_dates.csv"));
  const days = (name: string) => {
    const v = find(r, name)?.verdict;
    return v?.kind === "stuck" ? v.days : v?.kind;
  };

  it("works out that this file is day-first", () => {
    expect(r.dateOrder).toEqual({ used: "DMY", source: "file" });
    expect(days("Ada One")).toBe(12); // 18/11
    expect(days("Ben Two")).toBe(27); // 03/11 = 3 November here
  });
  it("reads text dates, timestamps and Excel day numbers", () => {
    expect(days("Cy Three")).toBe(10);
    expect(days("Di Four")).toBe(10);
    expect(days("Gu Seven")).toBe(5);
  });
  it("lists unreadable, impossible and future dates under 'needs a date', with reasons", () => {
    expect(days("Ed Five")).toBe("needsDate");
    expect(days("Ho Eight")).toBe("needsDate");
    expect(days("Fi Six")).toBe("needsDate");
    expect(r.issues.find((i) => i.code === "unreadable-date")!.rows).toEqual([6, 9]);
    expect(r.issues.find((i) => i.code === "future-date")!.rows).toEqual([7]);
  });
  it("says in the Notes column whether a date is unreadable or in the future", () => {
    expect(notesText(find(r, "Ed Five")!)).toBe("Status date not readable");
    expect(notesText(find(r, "Ho Eight")!)).toBe("Status date not readable");
    expect(notesText(find(r, "Fi Six")!)).toBe("Status date is in the future");
  });
  it("warns when it has to guess the date order", () => {
    const res = ok(runText("Name,Status,Status Date\nA,Offer Sent,03/04/2026\n"));
    expect(codes(res)).toContain("ambiguous-date-order");
    expect(res.dateOrder.source).toBe("settings");
  });
  it("reads a semicolon-separated, UTF-8 BOM file from European Excel", () => {
    const res = ok(runFile("samples/messy/semicolon_excel_europe.csv"));
    expect(find(res, "Zoë Müller")!.verdict).toMatchObject({ kind: "stuck", days: 10 });
    expect(find(res, "René Duval")!.verdict).toMatchObject({ kind: "stuck", days: 16 });
  });
});

describe("duplicates and the same person on two jobs", () => {
  const r = ok(runFile("samples/messy/duplicates.csv"));

  it("merges identical rows even when the email's capitals differ", () => {
    expect(allApps(r).filter((a) => a.name === "Hana Lee")).toHaveLength(1);
    expect(codes(r)).toContain("duplicate-row");
  });
  it("keeps the most recent of two disagreeing rows, and explains the choice", () => {
    const conflict = r.issues.find((i) => i.code === "conflicting-rows")!;
    expect(conflict.rows).toEqual([4, 5]);
    expect(conflict.action).toContain("Offer Sent, Tue 24 Nov 2026 (row 4)");
    // Offer Sent 6 days ago is inside the 7-day limit, so Tara is not on a list.
    expect(find(r, "Tara Reyes")).toBeUndefined();
  });
  it("keeps both of Lena Lee's jobs, each with its own manager, linked together", () => {
    const lena = allApps(r).filter((a) => a.name === "Lena Lee");
    expect(lena.map((a) => a.manager).sort()).toEqual(["Dana Wu", "Mike Torres"]);
    expect(lena[0].otherApplications).toHaveLength(1);
  });
  it("still balances", () => {
    expect(r.reconciliation).toMatchObject({ rowsRead: 6, duplicateRowsMerged: 2, applications: 4, balanced: true });
  });
});

describe("empty and unusable files", () => {
  it("treats an empty file as 'nothing to send', not an error", () => {
    const r = ok(runFile("samples/messy/empty.csv"));
    expect(r.managers).toEqual([]);
    expect(codes(r)).toEqual(["empty-file"]);
  });
  it("treats a header-only file as 'nothing to send'", () => {
    const r = ok(runFile("samples/messy/header_only.csv"));
    expect(r.managers).toEqual([]);
    expect(codes(r)).toEqual(["header-only"]);
  });
  it("treats a file of only blank lines as empty", () => {
    expect(codes(ok(runText("\n\n  \n")))).toEqual(["empty-file"]);
  });
  it("explains a missing required column in plain English", () => {
    const r = runFile("samples/messy/missing_status_column.csv");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.title).toBe("Some columns are missing");
      expect(r.message).toContain("Status");
      expect(r.message).toContain('"Status Date"');
    }
  });
  it("refuses an Excel file with instructions to save as CSV", () => {
    const r = runFile("samples/messy/not_a_csv.xlsx");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/Excel[\s\S]*CSV/);
  });
  it("refuses a PDF", () => {
    const pdf = new TextEncoder().encode("%PDF-1.7\n1 0 obj");
    const r = analyzeFile(pdf, "export.pdf", { asOf: SAMPLE_AS_OF, rules: DEFAULT_RULES });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.title).toBe("This isn't a CSV file");
  });
  it("reads an older Excel CSV that is not UTF-8, and says so", () => {
    // "José" in Windows Western encoding: é is the single byte 0xE9.
    const bytes = new Uint8Array([...new TextEncoder().encode("Name,Status,Status Date\nJos"), 0xe9, ...new TextEncoder().encode(",Offer Sent,2026-11-01\n")]);
    const r = ok(analyzeFile(bytes, "old.csv", { asOf: SAMPLE_AS_OF, rules: DEFAULT_RULES }));
    expect(find(r, "José")).toBeDefined();
    expect(codes(r)).toContain("encoding");
  });
  it("reads a text file with no header row as a missing-columns problem, not a crash", () => {
    const r = runText("Kai Lopez,kai@example.com,Plumber,Mike Torres,Offer Sent,2026-11-01\n");
    expect(r.ok).toBe(false);
  });
});

describe("other safety checks", () => {
  it("warns when the export looks old compared with the date days are counted to", () => {
    const r = ok(runFile("samples/sample_export.csv", dayFromISO("2026-12-31")!));
    expect(codes(r)).toContain("stale-export");
  });
  it("never lists a candidate in two places", () => {
    const r = ok(runFile("samples/sample_export.csv"));
    const ids = allApps(r).map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("changing a threshold changes who is stuck", () => {
    const rules = structuredClone(DEFAULT_RULES);
    rules.statuses.find((s) => s.name === "Assessment Completed")!.stuckAfterDays = 10;
    const r = ok(runFile("samples/sample_export.csv", undefined, rules));
    expect(find(r, "Omar Patel")).toBeDefined(); // 11 days
    expect(find(r, "Lena Smith")).toBeUndefined(); // 3 days
  });
});
