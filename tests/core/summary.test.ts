import { describe, expect, it } from "vitest";
import { fileSummary } from "@/core";
import { ok, runFile, runText } from "./helpers";

describe("the About this file line", () => {
  it("says what happened to the rows that are not in the table", () => {
    expect(fileSummary(ok(runFile("samples/messy/blank_fields.csv")))).toEqual({
      parts: ["9 rows: 6 candidates", "2 blank rows skipped", "1 row with no name or email left out (row 4)"],
      balanced: true,
    });
  });
  it("counts merged duplicates", () => {
    expect(fileSummary(ok(runFile("samples/messy/duplicates.csv"))).parts).toEqual(["6 rows: 4 candidates", "2 duplicate rows merged"]);
    expect(fileSummary(ok(runFile("samples/sample_export.csv"))).parts).toEqual(["47 rows: 44 candidates", "3 duplicate rows merged"]);
  });
  it("names the columns it did not use", () => {
    expect(fileSummary(ok(runFile("samples/messy/shuffled_and_extra_columns.csv"))).parts).toEqual([
      "4 rows: 4 candidates",
      'columns not used: "Source", "Notes"',
    ]);
  });
  it("is one short part for a clean file", () => {
    expect(fileSummary(ok(runText("Name,Status,Status Date\nA,Offer Sent,2026-11-20\n")))).toEqual({
      parts: ["1 row: 1 candidate"],
      balanced: true,
    });
  });
  it("lists a few row numbers and counts the rest", () => {
    const text = "Name,Email,Status,Status Date\n" + Array.from({ length: 6 }, () => ",,Offer Sent,2026-11-20").join("\n") + "\nA,a@x.com,Offer Sent,2026-11-20\n";
    expect(fileSummary(ok(runText(text))).parts).toContain("6 rows with no name or email left out (rows 2, 3, 4 and 3 more)");
  });
});
