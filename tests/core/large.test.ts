import { describe, expect, it } from "vitest";
import { makeLargeCsv } from "../../scripts/make-large-file";
import { ok, runText } from "./helpers";

describe("a very large file", () => {
  it("handles 12,000 messy rows quickly and accounts for every one", () => {
    const text = makeLargeCsv(12_000);
    const start = performance.now();
    const r = ok(runText(text));
    const ms = performance.now() - start;

    expect(r.reconciliation.rowsRead).toBe(12_000);
    expect(r.reconciliation.balanced).toBe(true);
    expect(r.reconciliation.duplicateRowsMerged).toBeGreaterThan(0);
    expect(r.reconciliation.needsDate).toBeGreaterThan(0);
    expect(r.managers.map((m) => m.name)).toEqual(["Dana Wu", "Mike Torres", "Priya Shah", "Unassigned"]);
    // Issues are summarised, not one per row.
    expect(r.issues.length).toBeLessThan(20);
    console.log(`12,000 rows analysed in ${Math.round(ms)} ms`);
    expect(ms).toBeLessThan(3000);
  });
});
