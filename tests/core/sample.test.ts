import { describe, expect, it } from "vitest";
import { allApps, codes, find, ok, runFile } from "./helpers";

/**
 * Expected results for the customer's sample export, counted by hand from the PDF
 * with days counted up to Monday 30 Nov 2026.
 */
describe("the customer's sample export", () => {
  const r = ok(runFile("samples/sample_export.csv"));

  it("accounts for every one of the 47 rows", () => {
    expect(r.reconciliation).toEqual({
      rowsRead: 47,
      blankRowsSkipped: 0,
      unusableRows: 0,
      duplicateRowsMerged: 3,
      applications: 44,
      stuck: 21,
      needsDate: 5,
      waiting: 14,
      closed: 4,
      balanced: true,
    });
  });

  it("makes one list per hiring manager, with Unassigned last", () => {
    expect(r.managers.map((m) => m.name)).toEqual(["Dana Wu", "Mike Torres", "Unassigned"]);
    expect(r.managers.map((m) => m.stuck.length)).toEqual([12, 4, 5]);
  });

  it("works out month-first dates from the file itself", () => {
    expect(r.dateOrder).toEqual({ used: "MDY", source: "file" });
    // 11/12/2026 is 12 November, not 11 December.
    const nia = find(r, "Nia Brown")!;
    expect(nia.verdict).toMatchObject({ kind: "stuck", days: 18 });
  });

  it("flags 'finished the assessment, nobody called' after 2 days", () => {
    expect(find(r, "Omar Patel")!.verdict).toMatchObject({ kind: "stuck", days: 11, thresholdDays: 2 });
    expect(find(r, "Lena Smith")!.verdict).toMatchObject({ kind: "stuck", days: 3 });
    // Pia Kim finished 2 days ago: not stuck yet.
    expect(find(r, "Pia Kim")).toBeUndefined();
  });

  it("flags 'invited to interview, never booked' after 3 days", () => {
    expect(find(r, "Kai Brown")!.verdict).toMatchObject({ kind: "stuck", days: 19, thresholdDays: 3 });
    expect(find(r, "Kai Brown")!.verdict).toMatchObject({ nextAction: expect.stringContaining("book") });
  });

  it("flags anyone in one status for more than a week", () => {
    expect(find(r, "Kai Lopez")!.verdict).toMatchObject({ kind: "stuck", days: 20, thresholdDays: 7 });
    // Ivan Santos (Plumber) has been Interview Scheduled for 5 days: fine.
    expect(find(r, "Ivan Santos", "Plumber")).toBeUndefined();
  });

  it("never lists rejected candidates", () => {
    for (const name of ["Jade Lee", "Eli Santos", "Quinn Brown", "Fay Lopez"]) expect(find(r, name)).toBeUndefined();
  });

  it("puts candidates with no date under 'needs a date' instead of dropping them", () => {
    const noDate = allApps(r).filter((a) => a.verdict.kind === "needsDate").map((a) => a.name).sort();
    expect(noDate).toEqual(["Carla Nguyen", "Eli Kim", "Lena Lee", "Pia Lee", "Quinn Santos"]);
  });

  it("puts candidates with no hiring manager in Unassigned", () => {
    const unassigned = r.managers.find((m) => m.isUnassigned)!;
    expect(unassigned.stuck.every((a) => a.job === "Electrician")).toBe(true);
    expect(codes(r)).toContain("missing-manager");
  });

  it("merges Hana Lee's identical rows into one", () => {
    const hana = find(r, "Hana Lee")!;
    expect(hana.mergedRows).toEqual([47]);
    expect(allApps(r).filter((a) => a.name === "Hana Lee")).toHaveLength(1);
  });

  it("uses the most recent row when two rows for the same job disagree, and says so", () => {
    const conflicts = r.issues.filter((i) => i.code === "conflicting-rows");
    expect(conflicts.map((c) => c.rows)).toEqual([
      [6, 48],
      [24, 25],
    ]);
  });

  it("keeps each of Lena Lee's three applications and links them", () => {
    const lena = allApps(r).filter((a) => a.name === "Lena Lee");
    expect(lena.map((a) => a.job).sort()).toEqual(["Electrician", "HVAC Technician", "Plumber"]);
    for (const a of lena) expect(a.otherApplications).toHaveLength(2);
  });

  it("sorts each list by longest wait first", () => {
    const days = r.managers[0].stuck.map((a) => (a.verdict.kind === "stuck" ? a.verdict.days : -1));
    expect(days).toEqual([...days].sort((a, b) => b - a));
  });
});

describe("every application is listed somewhere", () => {
  const r = ok(runFile("samples/sample_export.csv"));
  it("lists waiting and closed candidates, matching the counts", () => {
    for (const m of r.managers) {
      expect(m.waiting).toHaveLength(m.waitingCount);
      expect(m.closed).toHaveLength(m.closedCount);
    }
    const listed = r.managers.reduce((n, m) => n + m.stuck.length + m.needsDate.length + m.waiting.length + m.closed.length, 0);
    expect(listed).toBe(r.reconciliation.applications);
    const mike = r.managers.find((m) => m.name === "Mike Torres")!;
    expect(mike.closed.map((a) => a.name)).toEqual(["Eli Santos", "Fay Lopez", "Jade Lee"]);
    expect(mike.waiting.map((a) => a.name)).toContain("Pia Kim");
  });
});
