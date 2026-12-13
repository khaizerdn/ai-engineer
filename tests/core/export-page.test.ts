import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_RULES, htmlFileName } from "@/core";
import { buildExportPage, type ExportPageData } from "@/lib/export-page";
import { ok, runFile, SAMPLE_AS_OF } from "./helpers";

// The page is built in the browser from the live document; stand in for the bits it reads.
const VIEWER = 'console.log("viewer")</script><script>alert("not real")';

beforeEach(() => {
  vi.stubGlobal("document", {
    documentElement: { className: "h-full antialiased" },
    body: { className: "flex min-h-full flex-col" },
    styleSheets: [{ cssRules: [{ cssText: ".a { color: red; }" }, { cssText: "/* </style><script>x</script> */" }] }],
  });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(VIEWER)));
});
afterEach(() => vi.unstubAllGlobals());

function pageData(html: string): ExportPageData {
  const json = html.match(/<script type="application\/json" id="export-data">([\s\S]*?)<\/script>/)![1]!;
  return JSON.parse(json) as ExportPageData;
}

describe("the downloadable page", () => {
  const r = ok(runFile("samples/sample_export.csv", SAMPLE_AS_OF, DEFAULT_RULES));
  const dana = r.managers.find((m) => m.name === "Dana Wu")!;

  it("is the app's own screen: its styles, its viewer script and the data, opening where the user was", async () => {
    const html = await buildExportPage({ title: "Stuck candidates – Dana Wu", result: r, managers: [dana], manager: "", type: "stuck" });
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('<html lang="en" class="h-full antialiased">');
    expect(html).toContain('<body class="flex min-h-full flex-col">');
    expect(html).toContain(".a { color: red; }");
    expect(html).toContain('console.log("viewer")');
    expect(fetch).toHaveBeenCalledWith("/export-viewer.js", expect.anything());
    const data = pageData(html);
    expect(data.type).toBe("stuck");
    expect(data.result.asOf).toBe(SAMPLE_AS_OF);
  });

  it("holds only the managers in view, and none of the file notes", async () => {
    const html = await buildExportPage({ title: "t", result: r, managers: [dana], manager: "", type: "all" });
    const data = pageData(html);
    expect(data.result.managers.map((m) => m.name)).toEqual(["Dana Wu"]);
    expect(data.result.issues).toEqual([]);
    // Only Dana's candidates; Mike Torres appears only where her candidates also applied to his jobs.
    const people = data.result.managers.flatMap((m) => [...m.stuck, ...m.needsDate, ...m.waiting, ...m.closed]);
    expect(people.every((a) => a.manager === "Dana Wu")).toBe(true);
  });

  it("keeps text from the file and the styles from breaking out of the page", async () => {
    const odd = { ...dana.stuck[0]!, name: '</script><script>alert(1)</script>' };
    const html = await buildExportPage({
      title: "<b>x</b>",
      result: r,
      managers: [{ ...dana, stuck: [odd], needsDate: [], waiting: [], closed: [] }],
      manager: "",
      type: "all",
    });
    expect(html).toContain("<title>&lt;b&gt;x&lt;/b&gt;</title>");
    // Nothing can close the <script> or <style> it sits in, so no injected tag ever runs.
    expect(html).not.toContain("</script><script>alert(1)");
    expect(html).not.toContain('</script><script>alert("not real")');
    expect(html).not.toContain("</style><script>x");
    // Only the page's own two scripts close (a "</script>" inside the <style> block can't end anything there).
    expect(html.replace(/<style>[\s\S]*?<\/style>/, "").match(/<\/script>/g)).toHaveLength(2);
    expect(html.match(/<\/style>/g)).toHaveLength(1);
    expect(pageData(html).result.managers[0]!.stuck[0]!.name).toBe(odd.name);
  });

  it("works offline: no links to other files or sites", async () => {
    const html = await buildExportPage({ title: "t", result: r, managers: r.managers, manager: "", type: "all" });
    expect(html).not.toMatch(/<(script|link|img)[^>]+(src|href)=/);
  });

  it("explains a missing viewer instead of saving a broken page", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    await expect(buildExportPage({ title: "t", result: r, managers: [dana], manager: "", type: "all" })).rejects.toThrow(/viewer is missing/);
  });

  it("has a plain file name", () => {
    expect(htmlFileName("Dana Wu", SAMPLE_AS_OF, "Stuck candidates")).toBe("Stuck candidates - Dana Wu - 2026-11-30.html");
  });
});
