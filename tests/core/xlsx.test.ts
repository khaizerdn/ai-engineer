import { describe, expect, it } from "vitest";
import { buildXlsx, candidateSheet, DEFAULT_RULES, safeSheetName, xlsxFileName } from "@/core";
import { ok, runFile, SAMPLE_AS_OF } from "./helpers";

/** Read every file out of a ZIP made by buildXlsx (stored or deflated entries). */
async function unzip(bytes: Uint8Array): Promise<Record<string, string>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const files: Record<string, string> = {};
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true);
    const size = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const extra = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + nameLength));
    const start = at + 30 + nameLength + extra;
    let data = bytes.subarray(start, start + size);
    if (method === 8) {
      const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    }
    files[name] = new TextDecoder().decode(data);
    at = start + size;
  }
  return files;
}

describe("Excel spreadsheets", () => {
  const r = ok(runFile("samples/sample_export.csv", SAMPLE_AS_OF, DEFAULT_RULES));
  const dana = r.managers.find((m) => m.name === "Dana Wu")!;
  const rows = [...dana.stuck, ...dana.needsDate];

  it("contain every part Excel needs", async () => {
    const files = await unzip(await buildXlsx(candidateSheet(rows, "Dana Wu")));
    expect(Object.keys(files).sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
    ]);
    expect(files["xl/workbook.xml"]).toContain('<sheet name="Dana Wu"');
  });

  it("hold the table: a bold header row, then one row per candidate in the same order", async () => {
    const sheet = (await unzip(await buildXlsx(candidateSheet(rows, "Dana Wu"))))["xl/worksheets/sheet1.xml"]!;
    expect(sheet).toContain('<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Row</t></is></c>');
    for (const label of ["Candidate", "Candidate email", "Job title", "Hiring manager", "Type", "Status", "Status date", "Days waiting", "Next action", "Why", "Assessment score", "Also applied", "Notes"]) {
      expect(sheet).toContain(`>${label}</t>`);
    }
    expect(sheet.match(/<row /g)).toHaveLength(rows.length + 1);
    // Kai Lopez is first: row 2 of the export, 20 days, as numbers.
    expect(sheet).toContain('<c r="A2"><v>2</v></c><c r="B2" t="inlineStr"><is><t xml:space="preserve">Kai Lopez</t>');
    expect(sheet).toContain('<c r="H2" t="inlineStr"><is><t xml:space="preserve">2026-11-10</t></is></c><c r="I2"><v>20</v></c>');
    expect(sheet).toContain(">No date</t>"); // the no-status-date candidates
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain(`<autoFilter ref="A1:O${rows.length + 1}"/>`);
  });

  it("keep text as text: formulas are not run and special characters are escaped", async () => {
    const xml = (await unzip(
      await buildXlsx({ name: "x", columns: [{ label: "A", width: 10 }], rows: [["=HYPERLINK(\"http://x\")"], ["<b>Tom & Jerry</b>\u0007"]] }),
    ))["xl/worksheets/sheet1.xml"]!;
    expect(xml).not.toContain("<f>");
    expect(xml).toContain("=HYPERLINK(&quot;http://x&quot;)");
    expect(xml).toContain("&lt;b&gt;Tom &amp; Jerry&lt;/b&gt;</t>");
    expect(xml).not.toContain("\u0007");
  });

  it("give the same file for the same table", async () => {
    const a = await buildXlsx(candidateSheet(rows, "Dana Wu"));
    const b = await buildXlsx(candidateSheet(rows, "Dana Wu"));
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it("clean sheet and file names", () => {
    expect(safeSheetName("Ops [North]: A/B?")).toBe("Ops North A B");
    expect(safeSheetName("x".repeat(40))).toHaveLength(31);
    expect(xlsxFileName("Zoë O'Neil", SAMPLE_AS_OF)).toBe("Stuck candidates - Zoe O Neil - 2026-11-30.xlsx");
    expect(xlsxFileName("Unassigned", SAMPLE_AS_OF, "Candidates")).toBe("Candidates - Unassigned - 2026-11-30.xlsx");
  });
});
