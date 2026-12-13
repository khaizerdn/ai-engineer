import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, matchesSearch } from "@/core";
import { ok, runFile, SAMPLE_AS_OF } from "./helpers";

describe("the search box", () => {
  const r = ok(runFile("samples/sample_export.csv", SAMPLE_AS_OF, DEFAULT_RULES));
  const all = r.managers.flatMap((m) => [...m.stuck, ...m.needsDate, ...m.waiting, ...m.closed]);
  const find = (q: string) => all.filter((a) => matchesSearch(a, q)).map((a) => a.name);

  it("finds candidates by name, ignoring case", () => {
    expect(find("KAI LOPEZ")).toEqual(["Kai Lopez"]);
    expect(find("lopez").every((n) => n.toLowerCase().includes("lopez"))).toBe(true);
  });

  it("searches every column: email, job, manager, status, type, next action", () => {
    expect(find("kai.lopez@example.com")).toEqual(["Kai Lopez"]);
    expect(find("electrician").length).toBeGreaterThan(0);
    expect(all.filter((a) => matchesSearch(a, "unassigned")).every((a) => !a.manager)).toBe(true);
    // Every Offer Sent candidate, plus anyone whose other application is at Offer Sent ("Also applied").
    const offers = all.filter((a) => matchesSearch(a, "offer sent"));
    expect(offers).toEqual(expect.arrayContaining(all.filter((a) => a.status === "Offer Sent")));
    expect(offers.every((a) => a.status === "Offer Sent" || a.otherApplications.some((o) => o.status === "Offer Sent"))).toBe(true);
    expect(all.filter((a) => matchesSearch(a, "no status date")).some((a) => a.verdict.kind === "needsDate")).toBe(true);
  });

  it("needs every word to match, in any order", () => {
    expect(find("lopez kai")).toEqual(["Kai Lopez"]);
    expect(find("lopez nobody-has-this")).toEqual([]);
  });

  it("ignores accents and extra spaces, and an empty search matches everyone", () => {
    const zoe = { ...all[0]!, name: "Zoë Quinn" };
    expect(matchesSearch(zoe, "zoe")).toBe(true);
    expect(matchesSearch(zoe, "  ZOË   quinn ")).toBe(true);
    expect(find("   ")).toHaveLength(all.length);
  });
});
