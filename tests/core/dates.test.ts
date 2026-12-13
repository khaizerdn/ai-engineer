import { describe, expect, it } from "vitest";
import { decideDateOrder, dayFromISO, dayToISO, formatDay, parseDate, todayDay } from "@/core/dates";

const iso = (raw: string, order: "MDY" | "DMY" = "MDY") => {
  const d = parseDate(raw, order);
  return d === null ? null : dayToISO(d);
};

describe("parseDate", () => {
  it("reads every format in the sample export", () => {
    expect(iso("2026-11-10")).toBe("2026-11-10");
    expect(iso("12 Nov 2026")).toBe("2026-11-12");
    expect(iso("11/12/2026")).toBe("2026-11-12");
    expect(iso("11/18/2026")).toBe("2026-11-18");
  });

  it("reads other common export formats", () => {
    expect(iso("2026/11/10")).toBe("2026-11-10");
    expect(iso("2026-11-25T14:30:00Z")).toBe("2026-11-25");
    expect(iso("2026-11-25 09:15")).toBe("2026-11-25");
    expect(iso("12-Nov-26")).toBe("2026-11-12");
    expect(iso("12 November 2026")).toBe("2026-11-12");
    expect(iso("November 20, 2026")).toBe("2026-11-20");
    expect(iso("Nov 20 2026")).toBe("2026-11-20");
    expect(iso("Mon, 30 Nov 2026")).toBe("2026-11-30");
    expect(iso("1st Dec 2026")).toBe("2026-12-01");
    expect(iso("11/12/26")).toBe("2026-11-12");
    expect(iso("  2026-11-10  ")).toBe("2026-11-10");
  });

  it("reads Excel day numbers", () => {
    expect(iso("46346")).toBe("2026-11-20");
  });

  it("uses the date order only when a value could go either way", () => {
    expect(iso("03/04/2026", "MDY")).toBe("2026-03-04");
    expect(iso("03/04/2026", "DMY")).toBe("2026-04-03");
    // 18 can only be a day, whatever the setting says.
    expect(iso("18/11/2026", "MDY")).toBe("2026-11-18");
    expect(iso("11/18/2026", "DMY")).toBe("2026-11-18");
    expect(iso("20.11.2026", "MDY")).toBe("2026-11-20");
  });

  it("rejects dates that do not exist or are not dates", () => {
    expect(iso("31/02/2026")).toBeNull();
    expect(iso("2026-13-01")).toBeNull();
    expect(iso("next Tuesday")).toBeNull();
    expect(iso("")).toBeNull();
    expect(iso("N/A")).toBeNull();
    expect(iso("12345")).toBeNull();
  });
});

describe("decideDateOrder", () => {
  it("settles month-first from a value like 11/18/2026", () => {
    expect(decideDateOrder(["11/12/2026", "11/18/2026"], "DMY")).toMatchObject({ order: "MDY", source: "file", mixed: false });
  });
  it("settles day-first from a value like 18/11/2026", () => {
    expect(decideDateOrder(["03/11/2026", "18/11/2026"], "MDY")).toMatchObject({ order: "DMY", source: "file" });
  });
  it("falls back to settings and counts ambiguous values when the file gives no clue", () => {
    expect(decideDateOrder(["03/04/2026", "2026-11-10"], "MDY")).toMatchObject({ order: "MDY", source: "settings", ambiguousCount: 1 });
  });
  it("notices a file that mixes both orders", () => {
    expect(decideDateOrder(["11/18/2026", "18/11/2026", "11/19/2026"], "DMY")).toMatchObject({ order: "MDY", mixed: true });
  });
});

describe("day helpers", () => {
  it("round-trips ISO dates and formats them unambiguously", () => {
    const d = dayFromISO("2026-11-30")!;
    expect(dayToISO(d)).toBe("2026-11-30");
    expect(formatDay(d)).toBe("Mon 30 Nov 2026");
  });
  it("uses the local calendar date for today, not UTC", () => {
    // 11:30pm local on 30 Nov is still 30 Nov, whatever the UTC date is.
    expect(dayToISO(todayDay(new Date(2026, 10, 30, 23, 30)))).toBe("2026-11-30");
  });
});
