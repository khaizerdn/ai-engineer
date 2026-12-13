import { describe, expect, it } from "vitest";
import { buildHtmlReport, DEFAULT_RULES, htmlFileName } from "@/core";
import { ok, runFile, SAMPLE_AS_OF } from "./helpers";

/** The data the page's script reads. */
function pageData(html: string) {
  const json = html.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)![1]!;
  return JSON.parse(json) as { managers: { name: string }[]; rows: { name: string; k: string; m: number }[]; filter: string };
}

describe("exported HTML page", () => {
  const r = ok(runFile("samples/sample_export.csv", SAMPLE_AS_OF, DEFAULT_RULES));
  const dana = r.managers.find((m) => m.name === "Dana Wu")!;

  it("holds every candidate of the manager, stuck first, and opens on the filter given", () => {
    const html = buildHtmlReport({ title: "Stuck candidates – Dana Wu", asOf: SAMPLE_AS_OF, managers: [dana], initialFilter: "stuck" });
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain("<title>Stuck candidates – Dana Wu</title>");
    expect(html).toContain("Counted up to Mon 30 Nov 2026");
    const data = pageData(html);
    expect(data.rows).toHaveLength(20);
    expect(data.rows[0]!.name).toBe("Kai Lopez");
    expect(data.rows.filter((x) => x.k === "stuck")).toHaveLength(12);
    expect(data.filter).toBe("stuck");
    expect(html).toContain('id="manager" aria-label="Hiring manager" hidden'); // one manager: no dropdown
  });

  it("offers the manager dropdown when it holds several managers", () => {
    const html = buildHtmlReport({ title: "Stuck candidates – All managers", asOf: SAMPLE_AS_OF, managers: r.managers });
    const data = pageData(html);
    expect(data.managers.map((m) => m.name)).toEqual(r.managers.map((m) => m.name));
    expect(data.rows).toHaveLength(44);
    expect(html).not.toContain('aria-label="Hiring manager" hidden');
  });

  it("keeps text from the file from breaking out of the page", () => {
    const odd = { ...dana.stuck[0]!, name: '</script><script>alert(1)</script>' };
    const html = buildHtmlReport({ title: "<b>x</b>", asOf: SAMPLE_AS_OF, managers: [{ ...dana, stuck: [odd], needsDate: [], waiting: [], closed: [] }] });
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toContain("<title>&lt;b&gt;x&lt;/b&gt;</title>");
    expect(pageData(html).rows[0]!.name).toBe('</script><script>alert(1)</script>');
  });

  it("works offline: no links to other files or sites", () => {
    const html = buildHtmlReport({ title: "t", asOf: SAMPLE_AS_OF, managers: r.managers });
    expect(html).not.toMatch(/<(script|link|img)[^>]+(src|href)=/);
  });

  it("has a plain file name", () => {
    expect(htmlFileName("Dana Wu", SAMPLE_AS_OF, "Stuck candidates")).toBe("Stuck candidates - Dana Wu - 2026-11-30.html");
  });
});
